---
id: 0170
title: Marco único para los drawers de entidades — EntityDrawer con cinco arquetipos (catálogo, ficha maestra, documento, registro del sistema, libro); modo vista/edición según permiso y EditPolicy, con el motivo visible
status: Accepted
date: 2026-12-01
author: core-team
---

# 0170 — Marco único y arquetipos para drawers de entidades

**Enmienda:** [component-drawer.md](../../20-contracts/component-drawer.md) (§«Excepciones documentadas»: se retira la excepción de las fichas maestras; los drawers de entidades usan `DrawerLayout` a través del marco) y [component-document-sheet.md](../../20-contracts/component-document-sheet.md) (`DocumentDrawerShell` se apoyará en el marco). **Contrato:** [component-entity-drawer.md](../../20-contracts/component-entity-drawer.md). **Relacionado:** ADR-0083 (ficha documental), ADR-0091 (`EditPolicy`), ADR-0111 (comentarios), ADR-0136 (`Section`), ADR-0143 (wizards), ADR-0152 (pestañas de registro), ADR-0169 (salida documental: marco, bloques y arquetipos). **Diseño:** `docs/superpowers/specs/2026-12-01-entity-drawer-archetypes-design.md`.

## Contexto

Censo de los ~70 drawers de `frontend/features` (2026-12-01): unos 25 documentos usan `DocumentSheet`/`DocumentDrawerShell` (ADR-0083) y son el único armado unificado. El resto convive con tres armados hechos a mano: `Drawer` + `FormSplitLayout` (~20, catálogos), `Drawer` + `DrawerLayout` (~12, fichas grandes) y `Drawer` sin layout (~10).

Problemas:

- El modo vista solo cambia el aspecto (fondo gris, insignia «Vista», `fieldset` en cada drawer) y no se puede salir de él. `lib/entity-drawers.tsx` abre algunas entidades en vista y otras en edición, sin un criterio común.
- Las acciones de la cabecera no siguen un patrón: el menú ⋮ solo en documentos, íconos sueltos en otros drawers y Eliminar en el pie o en ninguna parte.
- Los títulos se escriben a mano (`overrideTitle`: «Ficha de Almacén #3», «Editar Almacén») aunque `useDrawerIdentity` los resuelve desde el registry.
- `Section` (ADR-0136) convive con grillas de `div`, y las pestañas salen de `DrawerLayout` o de un `TabBar` manual.
- `EditPolicy` protege las escrituras en el backend, pero el frontend no sabe si un registro está bloqueado ni por qué hasta que el PATCH falla con `DOCUMENT_LOCKED`.

## Decisión

### 1. Un marco: `EntityDrawer`

`EntityDrawer` (`@/features/_shared`) es dueño de seis zonas fijas:

- **Cabecera:** identidad de `useDrawerIdentity`, subtítulo obligatorio y `StatusBadge`.
- **Menú ⋮:** `DocumentActionsMenu` con todas las acciones, en orden fijo: siguiente paso, acciones del registro, salida documental y, al final, las destructivas.
- **Aviso de bloqueo**, con el motivo.
- **Pestañas** (`DrawerLayout`).
- **Riel** `EntitySidebar`, cuando el registro existe.
- **Pie:** Cancelar · «Crear {entidad}» / «Guardar cambios».

No admite props de escape (`className`, `headerActions`, `footer` libres). Vive en `features/_shared` y no en `components/shared`, porque necesita la sesión, los comentarios y la carga del registro.

### 2. Cinco arquetipos

Son combinaciones documentadas, no componentes aparte:

| Arquetipo | Señal | Cuerpo |
|---|---|---|
| `catalog` | ≤ 6 campos, sin datos derivados | `Section`, sin pestañas |
| `master` | Datos derivados o muchos campos | Pestañas: Resumen · temas · Relaciones |
| `document` | Transaccional con ciclo de vida | `DocumentSheet` actual |
| `record` | Importado o generado; nunca editable | `Section.Row` + Relaciones |
| `ledger` | Lista filtrada de otra entidad | `MetricStrip` + `Collection`, abajo |

### 3. Modo según permiso y política

Un registro existente abre editable. Abre en vista cuando:

- falta `{app}.change_{model}` (o el `changePermission` declarado en el registry);
- el backend informa `edit_lock.locked`;
- el arquetipo es `record` o `ledger`.

En todos esos casos se muestra el motivo. Los campos de `EditPolicy.mutable_when_locked` (por defecto `notes`) siguen editables con el registro bloqueado.

El arquetipo `document` toma del marco solo la cabecera, el ⋮, el riel y los estados: el estado y el ciclo de vida ya informan el bloqueo, y los documentos se editan en sus wizards.

### 4. `edit_lock` en el backend

`EditLockDetailMixin` agrega al detalle (no a la lista) el campo:

```
edit_lock: { locked, code, reason, mutable_fields, deletable, delete_reason }
```

Lo calcula `core.edit_policy.edit_lock(instance)`. Sin consultas adicionales para políticas que solo leen campos cargados.

El marco siempre pide el detalle al abrir y usa la fila de la lista como `placeholderData`. Mientras tanto, el formulario queda deshabilitado.

## Alternativas descartadas

- **Cinco componentes cerrados:** rígidos; las fichas grandes necesitarían escapes.
- **Solo contrato y lint:** es la situación actual.
- **Vista primero con botón «Editar»:** suma un clic a cada cambio.
- **Edición por sección:** costosa y rompe los formularios actuales.

## Consecuencias

Entrega por fases (spec §4.7):

0. ADR y contrato
1. `edit_lock`
2. Marco
3. Piloto `catalog` (bodega, UoM)
4. Resto de `catalog`
5. `master` (piloto Contacto)
6. `record` y `ledger`
7. `DocumentDrawerShell` sobre el marco
8. Cierre

En el cierre se retiran `FormSplitLayout`, `useDrawerMode` y `Drawer.mode`, y una prueba de contrato exige que toda entrada de `ENTITY_DRAWERS` fuera de las excepciones use `EntityDrawer` o `DocumentDrawerShell`.

Quedan fuera los wizards (ADR-0143), el modo incrustado del POS y los formularios de operación (desembolso, registro de préstamo, liquidación, pago, transferencia, fabricación avanzada, etapa móvil, importación RCV).

## Estado de la entrega (2026-12-02)

Fases 0–8 entregadas. `FormSplitLayout`, `useDrawerMode` y `Drawer.mode` están retirados; los formularios de operación usan `DrawerLayout` y derivan su modo localmente. `DrawerFrame` (`components/shared`) es el marco visual común de `EntityDrawer` y `DocumentDrawerShell`. La prueba `lib/__tests__/entity-drawers.frame.contract.test.ts` clasifica cada entrada de `ENTITY_DRAWERS`; las excepciones vigentes (wizards, inventario legado, préstamos, presupuesto, detalle de liquidación, estado de tarjeta y POS incrustado) llevan su motivo en esa prueba. Los `ledger` (`LedgerDrawer`, `CreditContactLedgerDrawer`, `PayrollPaymentsDrawer`) se quedaron como están por decisión del 2026-12-02: no son entidades del registro y el preset `ledger` cambiaría su posición.

**Reclasificación (2026-12-02):** `hr.payroll` y `treasury.bankloan` ya renderizaban `DocumentSheet`, así que pasan a `document`; `treasury.creditcardstatement` pasa de modal a `StatementDetailDrawer` (`record`). `accounting.budget` queda como excepción: es una matriz cuentas × 12 meses, no una ficha.

**Conteo de inventario (2026-12-02):** `inventory.inventorycount` sale de las excepciones. Las líneas pasan de la tabla legada con celdas de edición a `EditableCollection` (`inventoryCountLinesEditable`), y la ficha es un `DocumentSheet` (`document`) con el pie «Guardar / Aplicar Conteo», igual que la liquidación en borrador. El backend registra el tipo documental y su relación con el documento de ajuste. Quedan como excepciones permanentes los wizards (`production.workorder`, `tax.taxperiod`), el POS incrustado (`pos.session`) y el editor matricial de presupuestos.

**Cierre de los formularios de operación y ledgers (2026-12-02):** `TransferDrawer`, `PaymentFormDrawer`, `LoanDisburseDrawer`, `LoanRegisterDrawer` y `CreatePayrollDrawer` usan `EntityDrawer` (`catalog` sin registro); `LedgerDrawer`, `CreditContactLedgerDrawer` y `PayrollPaymentsDrawer` usan el arquetipo `ledger` (revierte la decisión del mismo día de dejarlos como estaban). `DocumentDrawerShell` deja de teñir el fondo y de mostrar la insignia «Vista», que ningún arquetipo de la propuesta tiene. Dos pruebas impiden la erosión: el contrato exige que cada drawer del registro renderice el marco, y una prueba de «ratchet» lista los únicos archivos que pueden montar `<Drawer>` a mano. Pendiente conocido: `JournalEntryDrawer` (formulario de asiento con modos propios).
