"""Servicio de sincronización de ventas de terminal (TUU).

Crea ejecuciones, consulta a TUU por tramos de hasta 30 días, conserva las
respuestas crudas y hace upsert de las ventas unificadas.
"""

from __future__ import annotations

import logging
from datetime import date, datetime, timedelta
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.db import models, transaction
from django.utils import timezone

from accounting.utils import get_default_vat_rate
from core.crypto import CryptoError
from treasury.integrations.tuu_client import (
    TuuAuthError,
    TuuClient,
    TuuError,
    TuuPage,
    TuuPlanError,
    TuuTransientError,
)
from treasury.integrations.tuu_normalizer import NormalizedSale, build_sales_report, split_vat
from treasury.models import (
    PaymentTerminalDevice,
    PaymentTerminalProvider,
    TerminalSale,
    TerminalSyncPayload,
    TerminalSyncRun,
    TerminalSyncRunSale,
    TerminalSyncSettings,
)

logger = logging.getLogger(__name__)

MAX_CHUNK_DAYS = 30
STALE_RUN_MINUTES = 60
AUTH_MESSAGE = "La API key de TUU fue rechazada. Revise la key del proveedor."
PLAN_MESSAGE = (
    "La cuenta TUU no tiene habilitado el reporte (plan PaaS requerido o servicio deshabilitado)."
)
TRANSIENT_MESSAGE = "TUU no respondió correctamente; se reintentará automáticamente."

_SALE_FIELDS = (
    "sale_id",
    "sequence_number",
    "location_id",
    "transaction_at",
    "status",
    "raw_status",
    "payment_type",
    "document_type",
    "instance",
    "card_brand",
    "card_bin",
    "card_issuer",
    "card_origin",
    "card_type",
    "installment_type",
    "installment_count",
    "acquirer_id",
    "currency",
    "sale_amount",
    "tip_amount",
    "cashback_amount",
    "total_amount",
    "commission_amount",
    "net_amount",
    "settlement_date",
    "settlement_id",
    "settlement_amount",
    "reconciliations",
    "items",
    "raw",
    "sources",
)


# ── Rangos ───────────────────────────────────────────────────────────────────


def split_range(start: date, end: date, max_days: int = MAX_CHUNK_DAYS) -> list[tuple[date, date]]:
    """Tramos inclusivos y consecutivos de hasta ``max_days`` días."""
    chunks: list[tuple[date, date]] = []
    cursor = start
    while cursor <= end:
        chunk_end = min(cursor + timedelta(days=max_days - 1), end)
        chunks.append((cursor, chunk_end))
        cursor = chunk_end + timedelta(days=1)
    return chunks


CRYPTO_MESSAGE = "No se pudo leer la API key del proveedor. Vuelva a ingresarla."


def find_provider_with_same_key(api_key: str, exclude_pk: int | None = None):
    """Otro proveedor TUU activo que ya usa ``api_key`` (o ``None``)."""
    if not api_key:
        return None
    others = PaymentTerminalProvider.objects.filter(
        provider_type=PaymentTerminalProvider.ProviderType.TUU, is_active=True
    )
    if exclude_pk is not None:
        others = others.exclude(pk=exclude_pk)
    for other in others:
        try:
            if other.get_api_key() == api_key:
                return other
        except CryptoError:
            continue  # credencial ilegible: no puede colisionar
    return None


def eligible_providers() -> models.QuerySet[PaymentTerminalProvider]:
    return PaymentTerminalProvider.objects.filter(
        provider_type=PaymentTerminalProvider.ProviderType.TUU,
        is_active=True,
        gateway_config__has_key="api_key_encrypted",
    )


def scheduled_range(
    settings: TerminalSyncSettings,
    today: date,
    pending_since: date | None = None,
    covered_until: date | None = None,
) -> tuple[date, date] | None:
    """Rango programado hasta hoy.

    En días cubre la ventana completa. En intervalos cortos cubre ayer y hoy, y se
    extiende hacia atrás, con tope en ``lookback_days``, hasta la fecha más antigua entre
    ``pending_since`` (venta con tarjeta aún sin ID de abono, que TUU asigna días después)
    y ``covered_until`` (hasta dónde llegó la última programada completa, para no dejar
    huecos tras corridas fallidas).
    """
    floor = today - timedelta(days=settings.lookback_days)
    if settings.interval_unit == TerminalSyncSettings.IntervalUnit.DAYS:
        start = floor
    else:
        start = today - timedelta(days=1)
        for since in (pending_since, covered_until):
            if since is not None:
                start = min(start, max(since, floor))
    if settings.history_start_date:
        start = max(settings.history_start_date, start)
    return None if start > today else (start, today)


def last_covered_date(provider: PaymentTerminalProvider) -> date | None:
    """Último día que una sincronización programada trajo completo.

    Una ``PARTIAL`` solo cuenta si fue por avisos: con ``error_message`` falló algún tramo.
    Las manuales no cuentan porque su rango puede no ser contiguo con lo ya traído.
    """
    complete = models.Q(status=TerminalSyncRun.Status.SUCCESS) | models.Q(
        status=TerminalSyncRun.Status.PARTIAL, error_message=""
    )
    return TerminalSyncRun.objects.filter(
        complete, provider=provider, trigger=TerminalSyncRun.Trigger.SCHEDULED
    ).aggregate(covered=models.Max("end_date"))["covered"]


def oldest_pending_settlement(
    provider: PaymentTerminalProvider, settings: TerminalSyncSettings, today: date
) -> date | None:
    """Fecha local de la venta con tarjeta más antigua sin ID de abono dentro de la ventana.

    Solo mira ``lookback_days`` hacia atrás: una venta que nunca recibe abono deja de
    arrastrar el rango al salir de esa ventana.
    """
    floor = today - timedelta(days=settings.lookback_days)
    oldest = (
        TerminalSale.objects.filter(
            provider=provider,
            settlement_id__isnull=True,
            status=TerminalSale.Status.COMPLETED,
            transaction_at__gte=timezone.make_aware(datetime.combine(floor, datetime.min.time())),
        )
        .exclude(payment_type=TerminalSale.PaymentType.CASH)
        .aggregate(oldest=models.Min("transaction_at"))["oldest"]
    )
    return timezone.localtime(oldest).date() if oldest else None


def stale_threshold_minutes(settings: TerminalSyncSettings) -> int:
    """Una corrida con reintentos puede durar hasta max_retries * espera; se suma holgura de 30 min."""
    return max(STALE_RUN_MINUTES, settings.max_retries * settings.retry_delay_minutes + 30)


def recover_stale_runs(now: datetime) -> int:
    """Marca como fallidas las ejecuciones RUNNING sin respuesta más allá del umbral."""
    minutes = stale_threshold_minutes(TerminalSyncSettings.get_settings())
    return TerminalSyncRun.objects.filter(
        status=TerminalSyncRun.Status.RUNNING,
        started_at__lt=now - timedelta(minutes=minutes),
    ).update(
        status=TerminalSyncRun.Status.FAILED,
        error_message=f"Sincronización interrumpida (sin respuesta por más de {minutes} minutos)",
        finished_at=timezone.now(),
    )


def is_sync_due(
    settings: TerminalSyncSettings, now_local: datetime, last_scheduled_at: datetime | None
) -> bool:
    """Corresponde sincronizar: habilitada y cumplido el intervalo desde la última programada."""
    if not settings.enabled:
        return False
    unit = settings.interval_unit
    if unit == TerminalSyncSettings.IntervalUnit.DAYS:
        if now_local.hour < settings.run_hour:
            return False
        if last_scheduled_at is None:
            return True
        elapsed = now_local.date() - timezone.localtime(last_scheduled_at).date()
        return elapsed >= timedelta(days=settings.interval_value)
    if last_scheduled_at is None:
        return True
    step = (
        timedelta(hours=settings.interval_value)
        if unit == TerminalSyncSettings.IntervalUnit.HOURS
        else timedelta(minutes=settings.interval_value)
    )
    return now_local - last_scheduled_at >= step


def manual_range(
    settings: TerminalSyncSettings, today: date, start: date | None, end: date | None
) -> tuple[date, date]:
    start = start or settings.history_start_date or today - timedelta(days=settings.lookback_days)
    end = end or today
    if start > end:
        raise ValidationError("La fecha inicial no puede ser posterior a la final.")
    if end > today:
        raise ValidationError("La fecha final no puede ser futura.")
    return start, end


# ── Ejecución ────────────────────────────────────────────────────────────────


def create_run(
    provider: PaymentTerminalProvider, start: date, end: date, trigger: str, user=None
) -> TerminalSyncRun:
    return TerminalSyncRun.objects.create(
        provider=provider,
        trigger=trigger,
        status=TerminalSyncRun.Status.RUNNING,
        start_date=start,
        end_date=end,
        started_at=timezone.now(),
        triggered_by=user,
    )


def _save_payloads(run: TerminalSyncRun, pages: list[TuuPage], start: date, end: date) -> None:
    TerminalSyncPayload.objects.bulk_create(
        [
            TerminalSyncPayload(
                run=run,
                report=page.report,
                chunk_start=start,
                chunk_end=end,
                page=page.page,
                http_status=page.http_status,
                request_body=page.request_body,
                response_body=page.response_body,
            )
            for page in pages
        ]
    )


def _fetch_chunk(
    run: TerminalSyncRun, client: TuuClient, start: date, end: date
) -> tuple[list[dict], list[dict], list[dict]]:
    """Trae A, B y C del tramo guardando los crudos de cada llamada recibida."""
    results: list[list[dict]] = []
    for fetch in (
        lambda: client.fetch_branch(start, end, cash=False),
        lambda: client.fetch_branch(start, end, cash=True),
        lambda: client.fetch_general(start, end),
    ):
        pages = fetch()
        _save_payloads(run, pages, start, end)
        results.append([row for page in pages for row in page.rows])
    return results[0], results[1], results[2]


def _coerce(field_name: str, value):
    field = TerminalSale._meta.get_field(field_name)
    return "" if value is None and not field.null else value


def _sale_values(sale: NormalizedSale, vat_rate: Decimal) -> dict:
    values = {name: _coerce(name, getattr(sale, name)) for name in _SALE_FIELDS}
    # TUU informa la comisión con IVA incluido; se guarda también desglosada.
    values["commission_net"], values["commission_vat"] = split_vat(sale.commission_amount, vat_rate)
    return values


def _upsert_chunk(
    run: TerminalSyncRun,
    sales: list[NormalizedSale],
    devices: dict[str, PaymentTerminalDevice],
) -> tuple[int, int]:
    existing = {
        s.natural_key: s
        for s in TerminalSale.objects.filter(
            provider=run.provider, natural_key__in=[s.natural_key for s in sales]
        )
    }
    to_create: list[TerminalSale] = []
    to_update: list[TerminalSale] = []
    unchanged: list[int] = []
    now = timezone.now()
    vat_rate = get_default_vat_rate()
    for sale in sales:
        values = _sale_values(sale, vat_rate)
        current = existing.get(sale.natural_key)
        if current is None:
            to_create.append(
                TerminalSale(
                    provider=run.provider,
                    natural_key=sale.natural_key,
                    serial_number=sale.serial_number,
                    device=devices.get(sale.serial_number),
                    first_seen_run=run,
                    last_seen_run=run,
                    **values,
                )
            )
            continue
        if not current.serial_number and sale.serial_number:
            current.serial_number = sale.serial_number
            current.device = devices.get(sale.serial_number)
            fill_in = True
        else:
            fill_in = False
            if current.serial_number != sale.serial_number and sale.serial_number:
                _warn(
                    run,
                    f"Venta {sale.natural_key}: el N° de serie cambió "
                    f"({current.serial_number} -> {sale.serial_number}); se conserva el guardado.",
                )
        changed = [n for n, v in values.items() if getattr(current, n) != v]
        for name in changed:
            setattr(current, name, values[name])
        current.last_seen_run = run
        if changed or fill_in:
            current.updated_at = now
            to_update.append(current)
        else:
            unchanged.append(current.pk)
    TerminalSale.objects.bulk_create(to_create)
    if to_update:
        TerminalSale.objects.bulk_update(
            to_update,
            [
                *_SALE_FIELDS,
                "commission_net",
                "commission_vat",
                "serial_number",
                "device",
                "last_seen_run",
                "updated_at",
            ],
        )
    if unchanged:
        TerminalSale.objects.filter(pk__in=unchanged).update(last_seen_run=run, updated_at=now)
    _record_outcomes(run, [s.pk for s in to_create], [s.pk for s in to_update], unchanged)
    return len(to_create), len(to_update)


def _record_outcomes(
    run: TerminalSyncRun, created: list[int], updated: list[int], unchanged: list[int]
) -> None:
    """Guarda qué pasó con cada venta del tramo.

    Un reintento vuelve a ver lo que ya escribió como «sin cambios»: se conserva el resultado
    anterior, y solo «sin cambios» puede pasar a «actualizada».
    """
    Outcome = TerminalSyncRunSale.Outcome
    TerminalSyncRunSale.objects.bulk_create(
        [
            TerminalSyncRunSale(run=run, sale_id=pk, outcome=outcome)
            for outcome, ids in (
                (Outcome.CREATED, created),
                (Outcome.UPDATED, updated),
                (Outcome.UNCHANGED, unchanged),
            )
            for pk in ids
        ],
        ignore_conflicts=True,
    )
    TerminalSyncRunSale.objects.filter(
        run=run, sale_id__in=updated, outcome=Outcome.UNCHANGED
    ).update(outcome=Outcome.UPDATED)


def _warn(run: TerminalSyncRun, message: str) -> None:
    if message not in run.warnings:
        run.warnings.append(message)


def _finish(run: TerminalSyncRun, status: str, error: str = "") -> TerminalSyncRun:
    run.status = status
    run.error_message = error
    run.finished_at = timezone.now()
    run.save()
    return run


def execute_run(run: TerminalSyncRun, client: TuuClient | None = None) -> TerminalSyncRun:
    """Ejecuta la sincronización del rango de ``run``.

    ``TuuTransientError`` se relanza tras guardar el progreso para que la tarea
    decida reintentar; credenciales/plan inválidos dejan la ejecución FAILED.
    """
    # Cada llamada es un intento nuevo: se descarta lo registrado por intentos previos.
    TerminalSyncPayload.objects.filter(run=run).delete()
    run.warnings = []
    run.fetched_count = 0
    run.updated_count = 0
    run.error_message = ""
    try:
        if client is None:
            client = TuuClient(run.provider.get_api_key())
        return _execute(run, client)
    except TuuTransientError:
        raise
    except CryptoError:
        return _finish(run, TerminalSyncRun.Status.FAILED, CRYPTO_MESSAGE)
    except Exception as exc:
        _finish(
            run,
            TerminalSyncRun.Status.FAILED,
            f"Error interno al sincronizar: {type(exc).__name__}",
        )
        raise


def _execute(run: TerminalSyncRun, client: TuuClient) -> TerminalSyncRun:
    devices = {
        d.serial_number: d for d in PaymentTerminalDevice.objects.filter(provider=run.provider)
    }
    ok_chunks = 0
    failures: list[str] = []
    for start, end in split_range(run.start_date, run.end_date):
        try:
            card, cash, general = _fetch_chunk(run, client, start, end)
        except TuuTransientError:
            run.error_message = TRANSIENT_MESSAGE
            run.save()
            raise
        except TuuAuthError:
            return _finish(run, TerminalSyncRun.Status.FAILED, AUTH_MESSAGE)
        except TuuPlanError:
            return _finish(run, TerminalSyncRun.Status.FAILED, PLAN_MESSAGE)
        except TuuError as exc:
            failures.append(f"Tramo {start}..{end}: {exc}")
            logger.warning("Tramo TUU fallido run=%s %s..%s", run.pk, start, end)
            continue
        sales, warnings = build_sales_report(card, cash, general)
        for warning in warnings:
            _warn(run, warning)
        with transaction.atomic():
            _upsert_chunk(run, sales, devices)
        run.fetched_count += len(sales)
        run.created_count = TerminalSale.objects.filter(first_seen_run=run).count()
        # Del registro por venta: coincide con la lista también tras reintentos.
        run.updated_count = run.run_sales.filter(
            outcome=TerminalSyncRunSale.Outcome.UPDATED
        ).count()
        ok_chunks += 1
        run.save()
    if failures:
        status = TerminalSyncRun.Status.PARTIAL if ok_chunks else TerminalSyncRun.Status.FAILED
        return _finish(run, status, " | ".join(failures))
    status = TerminalSyncRun.Status.PARTIAL if run.warnings else TerminalSyncRun.Status.SUCCESS
    return _finish(run, status)


def start_manual_runs(user, start: date | None, end: date | None) -> list[TerminalSyncRun]:
    """Crea un run MANUAL por proveedor elegible. ``ValidationError`` si no hay o el rango es inválido."""
    providers = list(eligible_providers())
    if not providers:
        raise ValidationError("No hay proveedores TUU activos con API key configurada.")
    start, end = manual_range(TerminalSyncSettings.get_settings(), timezone.localdate(), start, end)
    return [create_run(p, start, end, TerminalSyncRun.Trigger.MANUAL, user) for p in providers]


def enqueue_runs(runs: list[TerminalSyncRun], delay) -> None:
    """Encola cada run; si el broker falla, marca ese run FAILED y continúa con el resto."""
    for run in runs:
        try:
            delay(run.id)
        except Exception:
            logger.exception("No se pudo encolar el run de sincronización %s", run.id)
            run.status = TerminalSyncRun.Status.FAILED
            run.error_message = "No se pudo encolar la sincronización"
            run.finished_at = timezone.now()
            run.save(update_fields=["status", "error_message", "finished_at", "updated_at"])
