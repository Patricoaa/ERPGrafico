# Fase 4 de #276: frontend del producto (`ProductPriceEditor`) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** En el drawer de producto se definen la base (Fija | Abierta) y los ajustes en un solo tab, con un solo submit que escribe `pricing`. Las variantes usan el mismo vocabulario (Hereda | Propio | Recargo).

**Architecture:** El formulario RHF del producto incorpora `pricing`, con `base` como unión discriminada por `mode` y `adjustments` con `useFieldArray`, y lo envía en el mismo `FormData` (fase 3, `Product.pricing`). Los campos de una regla se extraen de `PricingRuleDrawer` a `PricingRuleFields`, que reciben un prefijo de ruta RHF; así los usan tanto la fila expandible del editor como el drawer. El drawer se mueve de `features/sales` a `features/inventory`. Los errores 400 del backend llegan con ruta (`pricing.adjustments.2.min_quantity`) y un helper de `lib/errors.ts` los aplica con `setError`.

**Tech Stack:** Next.js 16, TypeScript, RHF + Zod, TanStack Query, vitest + Testing Library (Node 24).

**Spec:** `docs/superpowers/specs/2026-11-28-pricing-unification-design.md` (§UI `ProductPriceEditor`, §API). Backend: PR #379 (fase 3). Contrato: `docs/20-contracts/api-contracts.md` §products (`pricing`).

## Global Constraints

- Zero `any`. No se usan colores Tailwind crudos, solo tokens semánticos. Los componentes compartidos se importan por barrel (`@/components/shared`). No hay `useQuery`/`useMutation` en componentes ni `@/lib/api` fuera de `features/*/api|hooks`. Los formularios usan RHF + `zodResolver` con el schema en `schema.ts`.
- ADR-0151: se envía solo el bruto (`gross`, `fixed_price_gross`). El neto se muestra derivado con `@/lib/vat`. Nunca se escribe `1.19`.
- Forma de escritura (api-contracts): `pricing = { base: { id?, mode, gross? }, adjustments: [{ id?, name, uom, operator, min_quantity, max_quantity, rule_type, fixed_price_gross, discount_percentage, start_date, end_date, priority, active }] }`.
  - Modos de producto: `FIXED | OPEN`.
  - Modos de variante: `INHERIT | FIXED | SURCHARGE`. En `SURCHARGE`, `gross` es el recargo.
- Forma de lectura (detalle): `pricing = { base: {id, mode, gross, net} | null, adjustments: PricingRule[], inherited_adjustments: (PricingRule & {scope: "category" | "template"})[] }`. Una variante sin base propia trae `base.mode = "INHERIT"`. El listado trae `list_price_gross`, `list_price_net` y `price_mode`.
- Si `pricing` no viene, las reglas no cambian. Lo que no viene en `adjustments` se desactiva. **Nunca se borra una regla y no hay acción de borrar.**
- Rutas de error del backend: `pricing.base`, `pricing.base.gross`, `pricing.base.mode`, `pricing.adjustments.{i}.<campo>` y `variant_updates.{i}.pricing.base.<campo>`.
- Copia (spec): el selector de la base dice `Fijo | Abierto` en el producto y `Hereda | Propio | Recargo` en la variante. En `Abierto` el texto explica que «el precio se pide en la venta».
- Se ejecuta con Node 24. Desde `frontend/`: `source ~/.nvm/nvm.sh && nvm use 24 >/dev/null && npm run test -- <ruta>`; DoD: `npm run type-check && npm run lint`.
- **Guardia `core/tests/test_sale_price_fields_gate.py`:** cada archivo que esta fase deja sin aciertos se quita de `ALLOWED_FRONTEND`. El ratchet hace fallar el test si una entrada ya no tiene aciertos. Correr con `cd backend && DEBUG=1 CACHE_BACKEND=locmem CHANNEL_BACKEND=locmem venv/bin/python -m pytest core/tests/test_sale_price_fields_gate.py -q`.
- **Fuera de esta fase (fase 5):** POS, `ProductSelector`, `VariantSelectorModal`, `productCardModel`, `ProductSelectionStep`, `types/pos.ts` y quitar `sale_price*` de `types/entities.ts` y de `features/inventory/types/index.ts`. En esta fase los tipos solo **ganan** campos nuevos.

## Review Focus

1. **Cancelar el drawer después de editar precios no guarda nada.** Ninguna interacción del editor llama a una mutación; solo lo hace el submit del producto (test en la tarea 4).
2. **Pasar de Fijo a Abierto con ajustes activos:** se pide confirmación. Al aceptar, los ajustes quedan `active=false` en el formulario y no se eliminan. Al cancelar, la base sigue en Fijo (test en la tarea 4).
3. **Un 400 con `pricing.adjustments.1.min_quantity`:** el error aparece en esa fila, que se expande, y el tab Precios queda marcado. No basta con un toast genérico (tests en las tareas 2 y 4).
4. **Editar un producto existente y guardar sin tocar precios** reenvía el mismo `pricing`. El backend no debe desactivar nada: los ids de los ajustes viajan en el payload (test de round-trip en la tarea 1).
5. **Una variante en Recargo con plantilla Abierta:** la UI muestra «precio abierto (heredado)» y no un monto (test en la tarea 5).

---

### Task 1: Schema y conversión lectura ↔ escritura de `pricing`

**Files:**
- Modify: `frontend/features/inventory/components/product/schema.ts`:
  - agrega `adjustmentSchema`, `productPricingSchema` y `variantPricingBaseSchema`;
  - en `productSchema` salen `sale_price`, `sale_price_gross`, `is_dynamic_pricing` y `uom_prices`, y entra `pricing`;
  - el refine de precio pasa a un `superRefine` sobre `pricing.base`.
- Create: `frontend/features/inventory/components/product/pricingForm.ts`.
- Modify: `frontend/features/inventory/types/index.ts` y `frontend/types/entities.ts`. Solo se agregan: `list_price_gross?: number | null`, `list_price_net?: number | null`, `price_mode?: PriceMode | null` y `pricing?: ProductPricingRead`.
- Test: `frontend/features/inventory/components/product/__tests__/pricingForm.test.ts`.

**Interfaces:**
- Produces:
  - Tipos: `type PriceMode = "FIXED" | "OPEN" | "SURCHARGE" | "INHERIT"`; `ProductPricingRead`; `PricingAdjustmentRead` (con `scope?`); `PricingAdjustmentFormValues = z.infer<typeof adjustmentSchema>`; `ProductPricingFormValues = z.infer<typeof productPricingSchema>`.
  - `productPricingSchema = z.object({ base: z.discriminatedUnion("mode", [z.object({mode: z.literal("FIXED"), id: z.number().optional(), gross: z.coerce.number().int().positive("El precio debe ser mayor a 0")}), z.object({mode: z.literal("OPEN"), id: z.number().optional()})]).nullable(), adjustments: z.array(adjustmentSchema) })`.
  - `variantPricingBaseSchema`: unión `INHERIT | FIXED(gross>0) | SURCHARGE(gross ≠ 0)`.
  - `pricingFormFromRead(read: ProductPricingRead | undefined): ProductPricingFormValues`. Sin lectura devuelve `{ base: { mode: "FIXED", gross: 0 }, adjustments: [] }`.
  - `pricingPayload(values: ProductPricingFormValues): ProductPricingWrite`. Redondea los brutos, no envía netos y omite los `id` ausentes.
  - `inheritedAdjustments(read): PricingAdjustmentRead[]`.

- [ ] **Step 1: Escribir los tests que fallan** en `pricingForm.test.ts`:
  - `round-trip conserva ids` (`pricingPayload(pricingFormFromRead(read))` mantiene `base.id` y cada `adjustments[i].id`, `active` incluido);
  - `OPEN no envía gross`;
  - `el payload no tiene claves *_net ni fixed_price`;
  - `gross se redondea` (`1450.6` → `1451`);
  - `sin lectura: base FIXED vacía`;
  - `productSchema exige base si can_be_sold y no es SUBSCRIPTION` (el error queda en `pricing.base.gross` con FIXED 0, y en `pricing.base` con base `null`);
  - `SUBSCRIPTION no exige base`;
  - `productSchema no tiene sale_price ni is_dynamic_pricing` (`Object.keys(productSchema.innerType().shape)`, o la forma que tome el schema tras `superRefine`).
- [ ] **Step 2: Correr** `npm run test -- features/inventory/components/product/__tests__/pricingForm.test.ts`. Esperado: FAIL (no existe el módulo).
- [ ] **Step 3: Implementar.** Al quitar los campos de `productSchema`, `type-check` falla en `ProductDrawer.tsx`. Esos usos se reemplazan en la tarea 4; por ahora se deja `pricing` con default y se arreglan solo las líneas que impiden compilar (defaults y `formData.append` de precios). Se elimina `uomPricesGrossPayload` y su test.
- [ ] **Step 4: Correr** el test, `npm run type-check` y `npm run lint`. Esperado: PASS.
- [ ] **Step 5: Commit** `feat(inventory): schema y conversión de Product.pricing en el formulario (#276)`.

### Task 2: Errores del backend con ruta → RHF

**Files:**
- Modify: `frontend/lib/errors.ts`.
- Test: `frontend/lib/__tests__/errors.applyApiFieldErrors.test.ts` (o el directorio de tests de `lib` que exista).

**Interfaces:**
- Produces: `applyApiFieldErrors<T extends FieldValues>(error: unknown, setError: UseFormSetError<T>, options?: { prefix?: string; known?: (path: string) => boolean }): string[]`.
  - Recorre `errorEnvelope(error).details`. Cada clave con puntos (`pricing.adjustments.2.min_quantity`) se aplica como ruta RHF, quitando `prefix` si viene.
  - Devuelve las rutas aplicadas. Las claves que `known` rechaza no se aplican, y el llamador muestra el toast.
  - Los valores `string[]` se unen con `" "`.

- [ ] **Step 1: Tests que fallan:**
  - `aplica rutas anidadas`;
  - `quita el prefijo` (`variant_updates.0.pricing.base.gross` con `prefix: "variant_updates.0."` → `pricing.base.gross`);
  - `ignora claves desconocidas`;
  - `sin envelope devuelve []`.
- [ ] **Step 2: Correr.** Esperado: FAIL.
- [ ] **Step 3: Implementar** reutilizando `errorEnvelope`, sin tocar `showApiError`.
- [ ] **Step 4: Correr** los tests y `npm run type-check`. Esperado: PASS.
- [ ] **Step 5: Commit** `feat(errors): aplicar errores de campo del backend con ruta anidada a RHF (#276)`.

### Task 3: `PricingRuleFields` y traslado de `PricingRuleDrawer` a inventory

**Files:**
- Create: `frontend/features/inventory/components/pricing/PricingRuleFields.tsx`.
- Move: `features/sales/components/PricingRuleDrawer.tsx` → `features/inventory/components/pricing/PricingRuleDrawer.tsx`, y `pricingRulePayload.ts` junto con su test, con `git mv`.
- Modify:
  - `features/inventory/index.ts` exporta `PricingRuleDrawer`;
  - `features/sales/index.ts` quita el export;
  - `lib/entity-drawers.tsx` hace el `dynamic` desde `@/features/inventory`;
  - `features/inventory/components/PricingRuleClientView.tsx`.
- Test: `frontend/features/inventory/components/pricing/__tests__/PricingRuleFields.test.tsx`.

**Interfaces:**
- Produces:
  - `PricingRuleFields<T extends FieldValues>({ control, prefix, productUomId, disabled }: { control: Control<T>; prefix: "" | \`pricing.adjustments.${number}\`; productUomId?: number | null; disabled?: boolean })`.
  - Renderiza nombre, unidad, condición (`operator` + `min_quantity`/`max_quantity`), tipo, valor (bruto con el neto derivado), vigencia y prioridad, ligados a `${prefix}.campo`.
  - No renderiza selector de producto ni de categoría: eso queda en el drawer.
- `PricingRuleDrawer` conserva su API pública y usa `PricingRuleFields` con `prefix=""`. Solo edita `layer=ADJUSTMENT`: si `initialData.layer === "BASE"`, muestra un aviso y un enlace a la ficha del producto en lugar del formulario.

- [ ] **Step 1: Tests que fallan:**
  - `PricingRuleFields escribe en la ruta con prefijo` (dentro de un `useForm`, escribir el bruto en la fila 1 deja `pricing.adjustments.1.fixed_price_gross`);
  - `DISCOUNT_PERCENTAGE oculta el precio`;
  - `BT muestra max_quantity`;
  - `el drawer no edita BASE`.
- [ ] **Step 2: Correr.** Esperado: FAIL.
- [ ] **Step 3: Implementar.** Se extraen los campos sin cambiar el comportamiento del drawer y se mueven los archivos. `grep -rn "PricingRuleDrawer\|pricingRulePayload" frontend --include=*.ts*` debe mostrar solo rutas de inventory.
- [ ] **Step 4: Correr** los tests nuevos, el de `pricingRulePayload` movido, `pricingRuleActions.test.ts`, `npm run type-check` y `npm run lint`. Esperado: PASS.
- [ ] **Step 5: Commit** `refactor(inventory): PricingRuleFields compartidos y PricingRuleDrawer pasa a inventory (#276)`.

### Task 4: `ProductPriceEditor` en el drawer de producto

**Files:**
- Create: `frontend/features/inventory/components/product/ProductPriceEditor.tsx`.
- Delete: `ProductPricingSection.tsx`, `ProductPricingTab.tsx` y `__tests__/ProductPricingSection.test.tsx`.
- Modify: `frontend/features/inventory/components/ProductDrawer.tsx`:
  - el tab "pricing" usa `ProductPriceEditor`;
  - los defaults salen de `pricingFormFromRead(initialData.pricing)`;
  - el submit agrega `formData.append("pricing", JSON.stringify(pricingPayload(data.pricing)))`;
  - `getTabsWithErrors` cuenta `pricing.*`;
  - el `catch` llama a `applyApiFieldErrors(error, form.setError)` y, si aplicó algo, salta al tab con error; si no, `showApiError`;
  - salen `useProductPricingRules`, `PricingRuleDrawer` anidado, `selectedPricingRule` / `pricingRuleDialogOpen` y todo `sale_price*` / `is_dynamic_pricing` / `uom_prices`.
- Test: `frontend/features/inventory/components/product/__tests__/ProductPriceEditor.test.tsx`.

**Interfaces:**
- Consumes: tareas 1 (`productPricingSchema`, `pricingFormFromRead`, `pricingPayload`, `inheritedAdjustments`), 2 (`applyApiFieldErrors`) y 3 (`PricingRuleFields`).
- Produces: `ProductPriceEditor({ control, productUomId, inherited }: { control: Control<ProductFormValues>; productUomId: number | null; inherited: PricingAdjustmentRead[] })`.

Comportamiento (spec §UI):
- **Base:** selector `Fijo | Abierto`. En Fijo muestra el bruto editable con el neto y el IVA derivados (`@/lib/vat`, tasa de `useVatRate`). En Abierto muestra el texto «El precio se pide en la venta» y oculta los ajustes.
- **Paso a Abierto:** si hay ajustes con `active=true`, se confirma con `ActionConfirmModal`. Al aceptar, los ajustes pasan a `active=false`. Al cancelar, no cambia nada.
- **Ajustes:** `FormLineItemsTable` con una fila resumen (nombre, condición, valor, vigencia y estado: Activa, Programada, Vencida o Inactiva) que se expande a `PricingRuleFields` con `prefix=pricing.adjustments.${i}`. La acción de la fila es Desactivar o Reactivar (cambia `active`), nunca Borrar. Una fila inactiva se ve atenuada con tokens semánticos. «+ Ajuste» agrega una fila con `uom = productUomId`, `operator "GE"`, `min_quantity 1`, `rule_type "FIXED"`, `priority 0` y `active true`.
- **Heredadas:** filas de solo lectura con la etiqueta «Categoría» o «Plantilla» y un enlace con `openEntity("inventory.pricingrule", id)` (de `useGlobalModalActions`).
- **Errores:** una fila con errores en `pricing.adjustments.{i}.*` se expande sola.

- [ ] **Step 1: Tests que fallan (RTL, sin mocks de red):**
  - `Abierto oculta los ajustes y muestra el texto de venta`;
  - `pasar a Abierto con ajustes activos pide confirmación y al aceptar los desactiva` (los valores quedan con `active=false` y la cantidad de filas no cambia);
  - `cancelar la confirmación deja Fijo`;
  - `Desactivar alterna active y no elimina la fila`;
  - `agregar ajuste usa la unidad base`;
  - `heredadas son de solo lectura y abren la regla` (el mock de `useGlobalModalActions` recibe `("inventory.pricingrule", id)`);
  - `fila con error se expande`;
  - `el editor no dispara mutaciones` (se espía `usePricingRuleMutations` y `useProductMutations`: 0 llamadas tras interactuar).
- [ ] **Step 2: Correr.** Esperado: FAIL.
- [ ] **Step 3: Implementar** el editor e integrarlo en `ProductDrawer`.
- [ ] **Step 4: Correr** los tests del editor, `features/inventory`, `npm run type-check` y `npm run lint`. Quitar de `ALLOWED_FRONTEND` `ProductDrawer.tsx` y `schema.ts`, y también `grossPricePayload.ts` si quedó sin aciertos; correr la guardia. Esperado: PASS.
- [ ] **Step 5: Commit** `feat(inventory): ProductPriceEditor — base y ajustes en un solo tab y un solo submit (#276)`.

### Task 5: Variantes con `Hereda | Propio | Recargo`

**Files:**
- Modify: `frontend/features/inventory/components/product/VariantQuickEditForm.tsx`, `BulkVariantEditForm.tsx`, `grossPricePayload.ts` (el archivo se elimina si queda vacío) y `features/inventory/components/product/schema.ts` si los schemas de estos formularios viven ahí.
- Create: `frontend/features/inventory/components/product/VariantPriceBaseField.tsx`.
- Test: `__tests__/variantPricing.test.ts(x)`.

**Interfaces:**
- Consumes: `variantPricingBaseSchema` y `PricingAdjustmentRead` (tarea 1), y `applyApiFieldErrors` con `prefix` (tarea 2).
- Produces:
  - `VariantPriceBaseField({ control, name, templateBase }: { control: Control<T>; name: Path<T>; templateBase: ProductPricingRead["base"] })`. Muestra el selector y el monto. En Recargo muestra «plantilla $X + recargo = $Y»; si la plantilla es OPEN, «precio abierto (heredado)».
  - `variantPricingPayload(base: VariantPricingBase): { pricing: { base: … } }`.

Comportamiento:
- **Quick edit:** se guarda con PATCH a la variante con `{ code, pricing }`. Sale `sale_uom` (deprecado y sin efecto en el precio). Los errores se aplican con `applyApiFieldErrors`.
- **Bulk:** se guarda con `variant_updates: selected.map(v => ({ id: v.id, pricing: variantPricingPayload(base).pricing }))` y `prefix` `variant_updates.{i}.`. Si llega un error de otra fila, se hace toast con el nombre de la variante.
- **Ajustes de la plantilla que aplican:** se muestran en solo lectura (desde `pricing.inherited_adjustments` con `scope === "template"`). Desaparecen los chequeos de `uom_prices`.
- **Fuera de alcance:** `copy_bom_from` en `variant_updates` ya no tiene efecto en el backend (la fase 3 dejó `variant_updates` solo con `id` y `pricing`, y antes tampoco funcionaba). El botón de copiar la BOM en bloque se quita o se deshabilita con un tooltip «próximamente». No se escribe una vía nueva aquí: se abre un issue aparte.

- [ ] **Step 1: Tests que fallan:**
  - `payload INHERIT sin gross`;
  - `payload SURCHARGE con recargo`;
  - `Recargo con plantilla OPEN muestra precio abierto heredado`;
  - `bulk arma variant_updates solo con id+pricing`;
  - `error variant_updates.0.pricing.base.gross se aplica al campo`.
- [ ] **Step 2: Correr.** Esperado: FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Correr** los tests, `npm run type-check` y `npm run lint`. Quitar `VariantQuickEditForm.tsx`, `BulkVariantEditForm.tsx` y `grossPricePayload.ts` de `ALLOWED_FRONTEND` y correr la guardia. Esperado: PASS.
- [ ] **Step 5: Commit** `feat(inventory): variantes con base Hereda/Propio/Recargo vía pricing (#276)`.

### Task 6: Columnas del listado, etiquetas, guardia y documentación

**Files:**
- Modify:
  - `frontend/features/inventory/entity-view/product.entity.tsx` y `productVariant.entity.ts`: el precio sale de `list_price_gross` / `price_mode`. Si es `OPEN`, se muestra «Abierto» como value kind o chip, no `$0`;
  - `frontend/lib/utils.ts` (etiquetas `sale_price` / `is_dynamic_pricing` → `list_price_gross` / `price_mode`);
  - `backend/core/tests/test_sale_price_fields_gate.py` (`ALLOWED_FRONTEND` sin los archivos limpiados);
  - `docs/10-architecture/adr/0163-precio-de-venta-como-reglas.md` (§Implementación: fase 4 hecha);
  - `docs/20-contracts/component-entity-drawers.md`, si nombra `PricingRuleDrawer` en `features/sales`.
- Test: el test existente de la entidad de producto o uno nuevo, `price column shows Abierto for OPEN`.

- [ ] **Step 1: Test que falla:** la columna de precio muestra «Abierto» cuando `price_mode === "OPEN"` y el monto de `list_price_gross` cuando es FIXED.
- [ ] **Step 2: Correr.** Esperado: FAIL.
- [ ] **Step 3: Implementar.** Sale el orden por `sale_price` del listado, si existe en la vista; el backend ordena por `list_price_gross`.
- [ ] **Step 4: Verificación completa:**
  - `npm run type-check && npm run lint && npm run test -- features/inventory lib`;
  - la guardia;
  - `grep -rnE "sale_price|is_dynamic_pricing|uom_prices|price_inheritance_mode|price_surcharge" frontend/features/inventory/components frontend/features/inventory/entity-view` → sin resultados.
  - En `ALLOWED_FRONTEND` solo quedan los archivos de la fase 5.
- [ ] **Step 5: Commit** `feat(inventory): listado y etiquetas leen list_price/price_mode; guardia sin archivos de producto (#276)`.
- [ ] **Step 6: Verificar en el navegador** (dev server, `http://192.168.1.86:3000`, tras `mutagen sync list` = Connected). Hay que crear un producto con base fija y un ajuste, editarlo, pasarlo a Abierto y cancelar el drawer sin guardar. Hacer lo mismo con una variante en Recargo. Anotar el resultado en el PR.
