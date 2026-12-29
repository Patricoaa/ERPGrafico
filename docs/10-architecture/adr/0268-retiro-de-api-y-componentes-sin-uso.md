---
id: 0268
title: Retirar rutas de API, componentes y hooks de contrato que nadie usa
status: Proposed
date: 2026-12-29
author: core-team
---

# 0268 — Retiro de API y componentes sin uso

Issue #989. Exigido por I12: cambia la API y los contratos.

## Contexto

La auditoría #970 encontró rutas de API y piezas de la capa 20 sin ningún consumidor. La API solo acepta sesiones de usuario y en el repositorio solo la consume el frontend.

## Decisión

**Rutas que se retiran**

| Ruta | Qué la reemplaza |
|---|---|
| `inventory/subscriptions/trigger_inspection/` | La tarea diaria `generate_subscription_orders` |
| `treasury/dashboard/future_maturities/` (ADR-0036, F5.3) | Las alertas diarias de vencimiento. Su tabla nunca llegó al frontend |
| `accounting/budget-items/` | Los ítems se leen y editan dentro de `budgets/` |
| `sales/orders/{id}/comments/` | `workflow/comments/` (ADR-0111) |

**Contratos que se retiran:** `PageTabs`, `usePaginatedFilters`, `useQueryLoading`, `useWindowWidth`, el `useStockValidation` global (el POS tiene el suyo) y `ui/badge` (`Badge`, `Chip` y `StatusBadge` de `@/components/shared`).

**También:** `PricingService.get_product_price` (usar `resolve_product_price(...).price_gross`) y `Checkbook.available_folios`.

## Se conserva, aunque hoy nadie lo use

- `production/orders/{id}/add-group-material/`: falta su pantalla (ADR-0237).
- `production/orders/{id}/annul_impact/`: conviene mostrarlo antes de anular una OT.
- `treasury/.../reapply-charges/`: corrige estados de tarjeta.
- `finances/api/trial-balance/`: base del balance de 8 columnas (#125).
- `recalcular_stock`: reconstruye el stock desde sus movimientos.
- `supplier_aging_report`: antigüedad de deuda con proveedores, par del reporte de clientes. Falta su pantalla.
- `rcv_group_candidates` y `build_sales`: los tests validan con ellas la lógica del cruce fiscal y de TUU.
- `ui/alert`: base de Shadcn, protegida por el test de `Banner`.

## Consecuencias

- Una integración externa que usara estas rutas recibiría 404. No se conoce ninguna.
- Los comentarios guardados no cambian: siguen en `workflow.Comment`.
