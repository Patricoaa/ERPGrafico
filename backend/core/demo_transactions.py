"""Transacciones de demostración (flag ``setup_demo_data --with-transactions``).

La carga base deja el catálogo, la tesorería y la contabilidad, pero ninguna operación: sin pedidos,
facturas, cobros, OT ni compras las pantallas de documentos aparecen vacías. Este módulo crea ese
flujo **por los servicios del dominio** (los mismos que usa la API), de modo que asientos, stock,
folios y estados quedan coherentes y no hay inserciones directas.

Cada escenario corre en su propio savepoint: si uno falla se informa y la carga sigue.
Es determinista (semilla fija) y solo para desarrollo; lo invoca ``setup_demo_data``, que ya exige DEBUG.
"""

from __future__ import annotations

import random
from dataclasses import dataclass, field
from datetime import timedelta
from decimal import Decimal
from typing import Callable

from django.db import transaction
from django.utils import timezone

from accounting.vat import net_from_gross
from billing.models import Invoice
from billing.note_checkout_service import NoteCheckoutService
from billing.services import BillingService
from contacts.models import Contact
from core.models import User
from inventory.models import Product, Warehouse
from inventory.services import PricingService
from production.models import WorkOrder
from production.services import WorkOrderService
from purchasing.services import PurchasingService
from sales.models import SaleOrder
from sales.services import SaleOrderService, SalesService
from treasury.models import PaymentMethod, TreasuryAccount, TreasuryMovement
from treasury.services import TreasuryService

SEED = 20261211
HISTORY_DAYS = 75

# (nombre, RUT, email, teléfono, límite de crédito o None, días de crédito)
CUSTOMERS = [
    (
        "Imprenta Austral SpA",
        "76123456-7",
        "compras@austral.cl",
        "+56987654321",
        Decimal("3000000"),
        30,
    ),
    (
        "Gráfica Los Andes Ltda.",
        "77234567-8",
        "pedidos@losandes.cl",
        "+56223456789",
        Decimal("1500000"),
        30,
    ),
    (
        "Constructora Pehuén",
        "76345678-9",
        "adquisiciones@pehuen.cl",
        "+56224567890",
        Decimal("5000000"),
        45,
    ),
    ("Colegio San Ignacio", "65987654-3", None, "+56229876543", Decimal("600000"), 30),
    ("Panadería La Espiga", "76456789-0", "contacto@laespiga.cl", None, None, 0),
    (
        "Clínica Veterinaria Patagonia",
        "76567890-1",
        "admin@vetpatagonia.cl",
        "+56961234567",
        Decimal("800000"),
        15,
    ),
    ("Estudio Jurídico Valdés", "76678901-2", "secretaria@valdes.cl", "+56222345678", None, 0),
    (
        "Municipalidad de Lo Prado",
        "69123456-K",
        "compras@loprado.cl",
        "+56227654321",
        Decimal("4000000"),
        60,
    ),
    ("Ferretería El Tornillo", "76789012-3", None, "+56955443322", None, 0),
    (
        "Agencia Publicitaria Norte",
        "76890123-4",
        "produccion@agnorte.cl",
        "+56977665544",
        Decimal("2000000"),
        30,
    ),
]

SUPPLIERS = [
    ("Papelera del Pacífico S.A.", "96701230-5", "ventas@papelpacifico.cl", "+56222110099"),
    ("Insumos Gráficos Chile Ltda.", "77012345-6", "despacho@insumosgc.cl", "+56225550011"),
]


@dataclass
class Report:
    done: dict[str, int] = field(default_factory=dict)
    failed: list[str] = field(default_factory=list)

    def ok(self, key: str, n: int = 1) -> None:
        self.done[key] = self.done.get(key, 0) + n


class DemoTransactions:
    def __init__(self, stdout, *, scale: int = 1):
        self.out = stdout
        self.scale = max(1, scale)
        self.rng = random.Random(SEED)
        self.report = Report()
        self.today = timezone.localdate()
        self._folio = 1000
        self._invoice_numbers: dict[str, int] = {}

    # ── infraestructura ────────────────────────────────────────────────────
    def _step(self, label: str, fn: Callable[[], object], *, quiet: bool = False):
        try:
            with transaction.atomic():
                return fn()
        except Exception as exc:  # noqa: BLE001 — la carga demo informa y sigue
            if not quiet:
                self.report.failed.append(f"{label}: {type(exc).__name__}: {exc}")
            return None

    def _day(self, days_ago: int):
        return self.today - timedelta(days=days_ago)

    def _next_number(self, dte: str) -> str:
        self._invoice_numbers[dte] = self._invoice_numbers.get(dte, 0) + 1
        return str(1000 + self._invoice_numbers[dte])

    # ── entrada ────────────────────────────────────────────────────────────
    def run(self) -> Report:
        if SaleOrder.objects.exists():
            self.report.failed.append(
                "Ya hay pedidos: no se duplican (usa --purge para empezar de cero)."
            )
            return self.report
        self.admin = User.objects.filter(is_superuser=True).first() or User.objects.first()
        self.warehouse = Warehouse.objects.first()
        self.customers = self._create_contacts()
        self.suppliers = self._create_suppliers()
        self._seed_sales()
        self._seed_purchases()
        self._seed_returns()
        self._seed_pos()
        self._advance_work_orders()
        self._calibrate_credit()
        return self.report

    # ── contactos ──────────────────────────────────────────────────────────
    def _create_contacts(self) -> list[Contact]:
        created = []
        for name, tax_id, email, phone, limit, days in CUSTOMERS:
            contact, _ = Contact.objects.get_or_create(
                tax_id=tax_id,
                defaults={"name": name, "email": email or "", "phone": phone or ""},
            )
            if limit is not None and hasattr(contact, "credit_enabled"):
                contact.credit_enabled = True
                contact.credit_limit = limit
                contact.credit_days = days
                contact.save()
            created.append(contact)
        self.report.ok("clientes", len(created))
        return created

    def _create_suppliers(self) -> list[Contact]:
        created = []
        for name, tax_id, email, phone in SUPPLIERS:
            contact, _ = Contact.objects.get_or_create(
                tax_id=tax_id, defaults={"name": name, "email": email, "phone": phone}
            )
            created.append(contact)
        self.report.ok("proveedores", len(created))
        return created

    # ── ventas ─────────────────────────────────────────────────────────────
    def _sellable(self, kind: str) -> list[Product]:
        qs = Product.objects.filter(
            can_be_sold=True, product_type=kind, is_active=True, has_variants=False
        )
        return [p for p in qs.order_by("id") if self._price_gross(p, Decimal("1")) > 0]

    @staticmethod
    def _price_gross(product: Product, qty: Decimal) -> Decimal:
        try:
            return Decimal(PricingService.resolve_product_price(product, qty).price_gross or 0)
        except Exception:  # noqa: BLE001
            return Decimal(0)

    def _line(self, product: Product, qty: int) -> dict:
        gross = self._price_gross(product, Decimal(qty))
        return {
            "product": product,
            "description": product.name,
            "quantity": Decimal(qty),
            "uom": product.uom,
            "unit_price": net_from_gross(gross),
            "unit_price_gross": gross,
        }

    def _order(self, customer: Contact, lines: list[dict], days_ago: int, channel: str = "SYSTEM"):
        data = {
            "customer": customer,
            "date": self._day(days_ago),
            "salesperson": self.admin,
            "lines": lines,
        }
        if channel:
            data["channel"] = channel
        return SalesService.create_sale_order(data)

    def _confirm(self, order: SaleOrder) -> SaleOrder:
        SaleOrderService().confirm(order, user=self.admin)
        order.refresh_from_db()
        return order

    def _invoice(
        self, order: SaleOrder, days_ago: int, dte: str = Invoice.DTEType.FACTURA
    ) -> Invoice:
        return BillingService.create_sale_invoice(
            order,
            dte,
            payment_method="CREDIT",
            status=Invoice.Status.POSTED,
            number=self._next_number(dte),
            date=self._day(days_ago),
        )

    def _pay(
        self, order: SaleOrder, invoice: Invoice | None, amount: Decimal, days_ago: int, method: str
    ):
        pm = PaymentMethod.objects.filter(method_type=method).first()
        account = (
            pm.treasury_account
            if pm and getattr(pm, "treasury_account", None)
            else TreasuryAccount.objects.first()
        )
        TreasuryService.create_movement(
            amount=amount,
            movement_type=TreasuryMovement.Type.INBOUND,
            payment_method=method,
            date=self._day(days_ago),
            created_by=self.admin,
            to_account=account,
            invoice=invoice,
            sale_order=order,
            payment_method_new=pm,
        )

    def _seed_sales(self) -> None:
        manufacturable = self._sellable("MANUFACTURABLE")
        storable = self._sellable("STORABLE")
        services = self._sellable("SERVICE")
        rng = self.rng
        customers = self.customers

        def pick_lines() -> list[dict]:
            lines = [self._line(rng.choice(manufacturable), rng.choice([50, 100, 250, 500, 1000]))]
            if rng.random() < 0.4 and services:
                lines.append(self._line(rng.choice(services), 1))
            if rng.random() < 0.25 and storable:
                lines.append(self._line(rng.choice(storable), rng.choice([1, 2, 5])))
            return lines

        def pick_stock_lines() -> list[dict]:
            return [self._line(rng.choice(storable), rng.choice([2, 5, 10]))] + (
                [self._line(rng.choice(services), 1)] if services else []
            )

        # (estado, cantidad): cubre cada vista de «Órdenes de venta» y los filtros de pago/despacho.
        plan = [
            ("draft", 3),
            ("confirmed", 5),
            ("invoiced", 5),
            ("partial", 4),
            ("paid", 6),
            ("delivered", 3),
            ("cancelled", 2),
        ]
        for state, count in plan:
            for _ in range(count * self.scale):
                customer = rng.choice(customers)
                days_ago = rng.randint(1, HISTORY_DAYS)
                # Sin OT pendiente se puede despachar: las entregas se siembran con stock, no con fabricación.
                lines = pick_stock_lines() if state == "delivered" else pick_lines()
                self._step(
                    f"venta {state}",
                    lambda s=state, c=customer, d=days_ago, ln=lines: self._sale(s, c, d, ln),
                )

    def _sale(self, state: str, customer: Contact, days_ago: int, lines: list[dict]) -> None:
        order = self._order(customer, lines, days_ago, channel="SYSTEM")
        if state == "draft":
            self.report.ok("ventas borrador")
            return
        order = self._confirm(order)
        if state == "cancelled":
            SalesService.cancel_sale_order(
                order, user=self.admin, reason="Anulada por el cliente (demo)"
            )
            self.report.ok("ventas anuladas")
            return
        self.report.ok("ventas confirmadas")
        if state == "confirmed":
            return
        invoice = self._invoice(order, max(days_ago - 1, 0))
        self.report.ok("facturas")
        if state == "invoiced":
            return
        total = Decimal(order.total)
        if state == "partial":
            self._pay(
                order, invoice, (total / 2).quantize(Decimal("1")), max(days_ago - 3, 0), "TRANSFER"
            )
            self.report.ok("cobros")
            return
        self._pay(
            order, invoice, total, max(days_ago - 3, 0), self.rng.choice(["TRANSFER", "CASH"])
        )
        self.report.ok("cobros")
        if state == "delivered":
            SalesService.dispatch_order(order, self.warehouse, self._day(max(days_ago - 5, 0)))
            self.report.ok("despachos")

    def _seed_returns(self) -> None:
        """Devoluciones de mercadería y notas de crédito sobre ventas ya entregadas y facturadas."""
        delivered = list(
            SaleOrder.objects.filter(delivery_status="DELIVERED", status="CONFIRMED").order_by(
                "id"
            )[:3]
        )
        for i, order in enumerate(delivered):
            line = order.lines.filter(product__product_type="STORABLE").first()
            if line is None:
                continue
            if i == 0:
                self._step("devolución", lambda o=order, ln=line: self._return(o, ln))
            elif i == 1:
                self._step("nota de crédito", lambda o=order: self._credit_note(o))

    def _return(self, order: SaleOrder, line) -> None:
        from sales.return_services import SalesReturnService

        SalesReturnService.register_merchandise_return(
            order,
            [{"product_id": line.product_id, "quantity": 1, "uom_id": line.uom_id}],
            self.warehouse,
            notes="Producto con falla (demo)",
        )
        self.report.ok("devoluciones")

    def _credit_note(self, order: SaleOrder) -> None:
        """Rebaja del 10 % sobre lo facturado, sin devolver mercadería."""
        invoice = order.invoices.filter(status=Invoice.Status.POSTED).order_by("id").first()
        NoteCheckoutService.process_full_checkout(
            original_invoice_id=invoice.id,
            note_type=Invoice.DTEType.NOTA_CREDITO,
            selected_items=[
                {
                    "product_id": line.product_id,
                    "line_id": line.id,
                    "quantity": str(line.quantity),
                    "unit_price": str((line.subtotal / line.quantity / 10).quantize(Decimal("1"))),
                    "reason": "Rebaja comercial (demo)",
                }
                for line in order.lines.filter(product__product_type="STORABLE")
            ],
            registration_data={"document_number": self._next_number("NC")},
            reason="Rebaja comercial (demo)",
            created_by=self.admin,
        )
        self.report.ok("notas de crédito")

    # ── punto de venta ─────────────────────────────────────────────────────
    def _seed_pos(self) -> None:
        from treasury.models import POSTerminal
        from treasury.pos_service import POSService

        terminal = POSTerminal.objects.first()
        if terminal is None:
            return
        counter = [
            p
            for p in self._sellable("MANUFACTURABLE")
            if p.name.startswith(("Fotocopia", "Impresión B/N"))
        ]
        counter += self._sellable("SERVICE")
        if not counter:
            return
        session = self._step(
            "sesión de caja",
            lambda: POSService.open_session(
                user=self.admin, terminal_id=terminal.id, opening_balance=Decimal("0")
            ),
        )
        if session is None:
            return
        self.report.ok("sesiones de caja")
        for _ in range(6 * self.scale):
            self._step("venta POS", lambda: self._pos_sale(session, counter))
        self._step(
            "cierre de caja",
            lambda: POSService.close_session(
                session=session, actual_cash=session.expected_cash, user=self.admin
            ),
        )

    def _pos_sale(self, session, products: list[Product]) -> None:
        customer = self.rng.choice(self.customers)
        order = self._order(
            customer,
            [self._line(self.rng.choice(products), self.rng.choice([1, 2, 5]))],
            0,
            channel="POS",
        )
        order.pos_session = session
        order.save(update_fields=["pos_session"])
        order = self._confirm(order)
        invoice = self._invoice(order, 0, dte=Invoice.DTEType.BOLETA)
        pm = PaymentMethod.objects.filter(
            method_type="CASH", treasury_account__isnull=False
        ).first()
        TreasuryService.create_movement(
            amount=Decimal(order.total),
            movement_type=TreasuryMovement.Type.INBOUND,
            payment_method="CASH",
            date=self.today,
            created_by=self.admin,
            to_account=session.treasury_account,
            invoice=invoice,
            sale_order=order,
            pos_session=session,
            payment_method_new=pm,
        )
        self.report.ok("ventas POS")

    # ── crédito ────────────────────────────────────────────────────────────
    def _calibrate_credit(self) -> None:
        """Los límites se fijan sobre el uso real para que haya clientes holgados, al límite y bloqueados."""
        factors = [Decimal("4"), Decimal("1.6"), Decimal("1.15"), Decimal("0.9"), Decimal("2.5")]
        credit = list(Contact.objects.filter(credit_enabled=True).order_by("id"))
        for i, contact in enumerate(credit):
            used = Decimal(contact.credit_balance_used or 0)
            if used <= 0:
                continue
            contact.credit_limit = (used * factors[i % len(factors)] / 100000).quantize(
                Decimal("1")
            ) * 100000 or Decimal("500000")
            contact.save(update_fields=["credit_limit"])

    # ── compras ────────────────────────────────────────────────────────────
    def _seed_purchases(self) -> None:
        buyable = list(
            Product.objects.filter(
                can_be_purchased=True, product_type="STORABLE", is_active=True
            ).order_by("id")
        )
        rng = self.rng
        plan = [("draft", 2), ("confirmed", 3), ("received", 4), ("billed", 3), ("paid", 3)]
        for state, count in plan:
            for _ in range(count * self.scale):
                supplier = rng.choice(self.suppliers)
                days_ago = rng.randint(3, HISTORY_DAYS)
                items = rng.sample(buyable, k=rng.randint(1, 3))
                self._step(
                    f"compra {state}",
                    lambda s=state, su=supplier, d=days_ago, it=items: self._purchase(s, su, d, it),
                )

    def _purchase(self, state: str, supplier: Contact, days_ago: int, items: list[Product]) -> None:
        lines = [
            {
                "product": p,
                "quantity": Decimal(self.rng.choice([10, 20, 50, 100])),
                "uom": p.uom,
                "unit_cost": (p.cost_price or Decimal("1000")) or Decimal("1000"),
            }
            for p in items
        ]
        order = PurchasingService.create_purchase_order(
            {"supplier": supplier, "date": self._day(days_ago), "lines": lines}
        )
        if state == "draft":
            self.report.ok("compras borrador")
            return
        PurchasingService.confirm_purchase(order, user=self.admin)
        self.report.ok("compras confirmadas")
        if state == "confirmed":
            return
        PurchasingService.receive_order(
            order, self.warehouse, receipt_date=self._day(max(days_ago - 2, 0))
        )
        self.report.ok("recepciones")
        if state == "received":
            return
        bill = BillingService.create_purchase_bill(
            order,
            supplier_invoice_number=f"F{self._next_number('PURCHASE')}",
            date=self._day(max(days_ago - 3, 0)),
        )
        self.report.ok("facturas de compra")
        if state == "billed":
            return
        pm = PaymentMethod.objects.filter(method_type="TRANSFER").first()
        account = (
            pm.treasury_account
            if pm and getattr(pm, "treasury_account", None)
            else TreasuryAccount.objects.first()
        )
        TreasuryService.create_movement(
            amount=Decimal(bill.total),
            movement_type=TreasuryMovement.Type.OUTBOUND,
            payment_method="TRANSFER",
            date=self._day(max(days_ago - 5, 0)),
            created_by=self.admin,
            from_account=account,
            invoice=bill,
            purchase_order=order,
            payment_method_new=pm,
        )
        self.report.ok("pagos a proveedores")

    # ── producción ─────────────────────────────────────────────────────────
    def _advance_work_orders(self) -> None:
        """Reparte las OT creadas al confirmar entre etapas: no todas quedan en la primera."""
        orders = list(
            WorkOrder.objects.filter(status__in=["DRAFT", "PLANNED", "IN_PROGRESS"]).order_by("id")
        )
        for i, work_order in enumerate(orders):
            steps = (0, 1, 2, 1, 2, 0)[i % 6]  # cuántas etapas avanzar
            for _ in range(steps):
                # Una OT que no puede seguir (aprobaciones pendientes) simplemente se queda en su etapa.
                if not self._step(
                    f"OT {work_order.number}", lambda w=work_order: self._advance(w), quiet=True
                ):
                    break
        self._schedule_work_orders(orders)

    def _schedule_work_orders(self, orders: list[WorkOrder]) -> None:
        """Fechas de entrega repartidas (atrasadas, próximas, lejanas y sin fecha) para que la lista no salga vacía."""
        offsets = (-4, 2, 5, None, -1, 9, 3, 14, None, 1, -2)
        for i, work_order in enumerate(orders):
            offset = offsets[i % len(offsets)]
            if offset is not None:
                WorkOrder.objects.filter(pk=work_order.pk).update(
                    estimated_completion_date=self.today + timedelta(days=offset)
                )

    def _advance(self, work_order: WorkOrder) -> bool:
        work_order.refresh_from_db()
        nxt = WorkOrderService.next_stage(work_order)
        if not nxt:
            return False
        WorkOrderService.transition_to(work_order, nxt, user=self.admin)
        self.report.ok("avances de OT")
        return True
