---
id: 0272
title: Fechas civiles e instantes, un solo criterio para el día de negocio
status: Accepted
date: 2026-12-30
author: core-team
---

# 0272 — Fechas civiles e instantes

Desarrolla la línea «fechas de negocio locales» del [ADR-0140](0140-emision-automatica-de-boletas-desde-tuu-y-rcv.md). Cambia la regla G47 y reemplaza el punto del [ADR-0160](0160-control-de-periodo-y-barra-de-informes.md) según el cual los atajos de período usan la fecha del equipo.

## Contexto

En staging, cuatro boletas vendidas el 29/12 a las 23:30 quedaron con fecha 30/12. La revisión completa mostró que no era un caso aislado:

- **El contrato no describía el sistema.** G47 pedía los datetimes en UTC, pero DRF los entrega con el desfase de Chile (`-03:00`), y solo los `.isoformat()` escritos a mano salen en UTC. Quien cortaba el texto para sacar el día acertaba o fallaba según el endpoint.
- **El contrato no nombraba la zona.** La regla de usar el día de Chile estaba solo en las consecuencias del ADR-0140, y una guía traía `timezone.now().date()` como ejemplo.
- **«Hoy» salía de cuatro sitios:** el servidor, el equipo en hora local, el equipo en UTC y `now()` en UTC del backend.
- **El navegador enviaba una fecha que nadie había elegido.** En una venta no se puede escoger la fecha del documento, pero se enviaba la que la pantalla tenía cargada. Un POS abierto pasada la medianoche o un borrador retomado al día siguiente usaban la del día anterior.

## Decisión

1. **Dos tipos que no se mezclan.** *Fecha civil*: el día de un documento o vencimiento, `YYYY-MM-DD`, sin zona. *Instante*: cuándo ocurrió algo, ISO-8601 con desfase explícito.
2. **El desfase puede ser cualquiera.** `Z`, `+00:00` y `-03:00` son el mismo instante. A cambio, nadie obtiene el día cortando el texto.
3. **La zona del negocio es `America/Santiago`**, para calcular y para mostrar, sea cual sea la del equipo.
4. **Backend:** hoy es `timezone.localdate()`; el día de un instante, `timezone.localdate(x)`; su texto, `timezone.localtime(x)`.
5. **Frontend:** `@/lib/business-date` es la única fuente. `businessToday()` y `businessTodayDate()` dan hoy, `businessDayOf(x)` el día de un instante, y `businessNow()` sigue al reloj del servidor. `toDateOnlyISO` es solo para la `Date` de un calendario.
6. **Si el usuario no elige la fecha, no se envía:** la pone el servidor. La venta deja de mandar `document_date`; el endpoint la sigue aceptando.
7. **`useServerDate` se vuelve a pedir al cambiar el día** en Chile.
8. **Controles:** `test_no_utc_today.py` en el backend y la regla ESLint `dates/no-device-day` en el frontend. Los tests del frontend corren con la zona del negocio.

## Consecuencias

- La hora que se ve coincide con la de los documentos impresos aunque el equipo tenga otra zona.
- Los documentos ya emitidos no cambian.
- Un segundo local en otra zona (Magallanes, Isla de Pascua) exigiría llevar la zona a la empresa o a la sucursal. Hoy no hace falta.
- Los controles leen el código, no los tipos: el del backend reconoce un instante por su nombre (`*_at`, `moment`, `history_date`) y no ve los demás.
- Un formulario abierto desde antes de medianoche conserva la fecha que muestra: el usuario la ve y puede cambiarla.

## Alternativas consideradas

- **Pasar DRF a UTC** para cumplir el contrato anterior: cambia toda la API sin ganar nada, porque el instante es el mismo, y rompería a quien aún corte el texto.
- **`TIME_ZONE = "UTC"`:** Django agruparía y filtraría por día UTC en informes y cierres.
- **La zona del equipo para mostrar:** dos cajas podrían ver días distintos para la misma venta.
- **`Temporal` o una biblioteca de zonas:** `Temporal` no está en todos los navegadores que se usan, y `Intl` ya resuelve los pocos casos que hay.
