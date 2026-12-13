# Cierres: gestión integral por ejercicio y mes — Plan de implementación

**Meta:** reemplazar la tabla en árbol de `/accounting/closures` por una pantalla de trabajo: selector de ejercicio, 12 cards de mes y dos secciones lado a lado (F29 y contable).

**Diseño aprobado:** `mockups/cierres.html`.

**Alcance:** frontend, más **un endpoint de lectura en el backend** (ver §2). No cambian las reglas de cierre, los modelos ni los asistentes.

## 1. Qué se mantiene, qué se elimina

| Pieza | Destino |
|---|---|
| `DeclarationWizard` | Sin cambios. Ya abre en la fase que corresponde y ya se oculta al abrir un documento. |
| `FiscalYearClosingWizard`, `NewFiscalYearWizard` | Sin cambios |
| `useReopenConfirm` | Se reutiliza para reabrir períodos |
| `useAccountingPeriods`, `useFiscalYears`, `useTaxPeriods` | Se reutilizan |
| `Section.Checklist` + `openEntity` | Se reutilizan: ya dan "Ver" y la apertura de cada documento en su pestaña |
| `AccountingPeriodCloseChecklistModal` | **Se elimina.** Su contenido pasa a la sección contable |
| `closureEntity`, `closureActions`, `closureTree` | **Se eliminan.** Las reglas de `monthState`, `yearState` y `closureActionList` se conservan en `closureModel.ts` |

## 2. Backend necesario

Las cards muestran "Tareas pendientes" por mes, y hoy ese dato solo existe en `status_check`, período por período. Pedirlo 12 veces desde el navegador es inaceptable.

`GET /api/tax/closing-overview/?year=2026` devuelve siempre 12 filas:

```json
{ "month": 10,
  "tax":  { "id": 41, "status": "CLOSED", "declaration_summary": { } },
  "acct": { "id": 57, "status": "OPEN" },
  "draft_entries_count": 2,
  "draft_invoices_count": 0 }
```

- `tax` y `acct` son `null` si el período no existe.
- La consulta va en un selector de `tax`, con conteos agrupados por mes. El número de consultas no depende de las filas (I14).
- Mismos permisos que el listado de períodos.

## 3. Reglas de la pantalla

**Estado contable de la card**, en este orden:

| Condición | Etiqueta |
|---|---|
| Sin período | Sin iniciar ("—" en la card) |
| `acct` cerrado | Cerrado |
| F29 sin cerrar | Espera F29 |
| Borradores > 0 (asientos o facturas) | **Tareas pendientes** ("N tareas" en la card) |
| Resto | Por cerrar |

**Estado F29:** Sin iniciar · Por declarar · Por pagar · Pagado · Cerrado, derivado con `deriveF29Phase`.

- Los sugeridos (nóminas, conciliaciones, cuadre) no cambian el estado de la card.
- Todos los estados se pintan con `StatusBadge` (I7), con `label` propio.
- Las cards de mes son un `radiogroup` sobre `CardSurface` (rol `choice`, con la cinta CMYK al elegir).
- Ejercicio y mes viven en la URL (`?year=&month=`). Sin parámetros: año actual y primer mes con cierre pendiente.
- "Cierre anual" conserva la regla actual: se habilita si **todos los períodos existentes** están cerrados. El avance se muestra como x/12.
- Declarar F29 sigue bloqueado si no hay período contable o si está cerrado.

## 4. Diferencias con el mockup

1. **Antes de declarar no hay PPM ni retenciones.** Se ingresan en el asistente. La sección muestra IVA débito, crédito y remanente, con la nota "antes de cargos manuales". Con la declaración registrada muestra el total real.
2. **Reabrir** usa el diálogo actual (`useReopenConfirm`), no el campo en línea.
3. **Cerrar período contable** pide confirmación (`ActionConfirmModal`), porque desaparece el modal que hacía de confirmación.
4. **Reabrir ejercicio** hoy no pide confirmación; se agrega.

## 5. Tareas

### PR 1 — ADR y endpoint

- [ ] `docs/10-architecture/adr/0216-cierres-gestion-integral.md`: endpoint nuevo (I12) y salida de la colección en árbol y su barra (ADR-0158, I13). La tira de meses es un selector, no una colección.
- [ ] Test del selector: 12 meses, períodos ausentes, conteos de borradores, aislamiento entre años.
- [ ] Test de consultas constantes (`assertNumQueries`).
- [ ] Selector, serializer, acción y ruta en `backend/tax/`.
- [ ] `pytest tax` y `ruff`.

### PR 2 — Pantalla (desde `master`, con PR 1 ya mergeado)

**Datos y lógica** (`frontend/features/accounting/`)

- [ ] `utils/closureModel.ts` + tests: estados de §3, acción principal por fase, mes por defecto, `canCloseYear`.
- [ ] `hooks/useClosingOverview.ts`, con su query key colgada de `ACCOUNTING_PERIODS_QUERY_KEY` para que las mutaciones actuales la invaliden.
- [ ] Refrescar resumen y checklist al volver de una pestaña de documento (hoy lo hace el modal con `documentActive`).
- [ ] Hooks de F29 para la sección (cálculo como lectura y declaración del mes), exportados desde el barrel de `features/tax`. El cálculo no crea registros.
- [ ] `utils/accountingCloseChecklist.ts`: mover `buildItems` desde el modal.

**Componentes** (`components/closures/`)

- [ ] `FiscalYearBar.tsx`: selector, avance x/12, cierre anual, nuevo ejercicio.
- [ ] `MonthStrip.tsx`: 12 cards, flechas de teclado, scroll al mes elegido.
- [ ] `TaxClosingPanel.tsx`: cifras, pasos, un botón por fase, comprobante, reabrir.
- [ ] `AccountingClosingPanel.tsx`: checklist, cerrar, reabrir, iniciar período.
- [ ] `AccountingClosuresClientView.tsx`: solo composición. Lado a lado; apilado en pantallas angostas.
- [ ] Estados `loading` (Skeleton), `empty` y error (I8). Actualizar `loading.tsx`.
- [ ] Permisos: cerrar y reabrir siguen validados por el backend; mostrar el error con `showApiError`.

**Limpieza**

- [ ] Borrar el modal, `closureEntity`, `closureActions`, `closureTree` y sus tests.
- [ ] Ajustar `modal-policy.ratchet.test.ts` y `accounting.query.test.ts`.
- [ ] Buscar en `docs/20-contracts` referencias a la colección de cierres y actualizarlas.
- [ ] Decidir si `mockups/` se borra o se conserva fuera del repo.

**Verificación**

- [ ] `npm run type-check`, `npm run lint`, `npm run test`.
- [ ] En el dev server (con Mutagen conectado): un mes completo (borrador → F29 → pago → cierre → contable → reapertura), cierre anual, `?modal=fy`, claro y oscuro, 1280 y 800 px.

## 6. Se mantiene como está

- No se puede crear un ejercicio con meses abiertos, así que no se puede abrir 2027 antes de cerrar diciembre de 2026. Cambiarlo es otra tarea.
- `/accounting/tax` sigue redirigiendo aquí.
