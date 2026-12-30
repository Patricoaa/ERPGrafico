---
layer: 20-contracts
doc: component-datepicker
status: active
owner: frontend-team
last_review: 2026-04-25
stability: beta
---

# Date Picker Components — Contracts

Todos los selectores de fecha deben seguir uno de los **dos patrones estándar** definidos aquí. No crear nuevas implementaciones ad-hoc con `Popover + Calendar` manual.

---

## Cuándo usar cada patrón

| Contexto | Patrón | Componente |
|----------|--------|------------|
| Campo de fecha en formulario (suelto o con validación de periodo) | Single date en form | `PeriodValidationDateInput` |
| Período en barra de lista / informe / drawer | Período (rango) | `PeriodPicker` (ADR-0160) |

---

## Patrón 1 — Single date en formulario: `PeriodValidationDateInput`

### Props 🟡

| prop | type | required | default | notes |
|------|------|----------|---------|-------|
| `date` | `Date \| undefined` | ✅ | — | Fecha controlada |
| `onDateChange` | `(date: Date \| undefined) => void` | ✅ | — | Callback al seleccionar |
| `label` | `string` | ❌ | `"Fecha Emisión"` | Legend del fieldset |
| `placeholder` | `string` | ❌ | `"Seleccionar fecha"` | Texto cuando no hay fecha |
| `disabled` | `boolean` | ❌ | `false` | |
| `required` | `boolean` | ❌ | `true` | Muestra `*` rojo |
| `validationType` | `'tax' \| 'accounting' \| 'both'` | ❌ | `'tax'` | Tipo de validación de periodo |
| `onValidityChange` | `(isValid: boolean) => void` | ❌ | — | Notifica si el periodo está abierto |
| `className` | `string` | ❌ | — | Clases adicionales en el LabeledContainer |

### Uso estándar

```tsx
// Fecha de emisión (validación tributaria — caso más común)
<PeriodValidationDateInput
  date={docDate}
  onDateChange={setDocDate}
  label="Fecha Emisión"
  validationType="tax"
  onValidityChange={onPeriodValid}
/>

// Asiento contable (validación contable)
<PeriodValidationDateInput
  date={selectedDate}
  onDateChange={setSelectedDate}
  label="Fecha"
  validationType="accounting"
/>

// Fecha sin validación de periodo (NO usar custom inline — aún usar este componente)
<PeriodValidationDateInput
  date={transferDate}
  onDateChange={setTransferDate}
  label="Fecha del Traspaso"
  validationType="tax"      // requerido — pasar el tipo más apropiado
  required={false}
/>
```

### Características técnicas

- **Wrapper**: `LabeledContainer` (fieldset notched-field)
- **Trigger height**: `h-6` (token estándar) — igual que `LabeledInput`
- **Ícono**: `CalendarIcon` **dentro del Button**, no en prop `icon=` del LabeledContainer
- **Locale**: `es` siempre (declarado explícitamente)
- **Formato display**: `"PPP"` → "1 de enero de 2025"
- **Validación**: hook `usePeriodValidation` — **no usar `validateAccountingPeriod` action directamente**
- **Valor**: una `Date` a medianoche local, también desde los atajos. Se guarda con `toDateOnlyISO(d)`, nunca con `toISOString()`
- **Spinner**: `Loader2` como suffix durante validación asíncrona

### Invariante de altura

El trigger Button debe usar `h-6 p-0` (token estándar). `DatePicker.tsx` interno ya incluye `h-6` — los consumidores **no** deben pasar override de altura.

> [!NOTE]
> Versiones anteriores usaban `h-[1.5rem]`. El primitivo ahora declara `h-6` internamente (R2). `PeriodValidationDateInput` ya no requiere override de altura.

---

## Patrón 2 — Período (rango) en barras, informes y drawers: `PeriodPicker` (ADR-0160)

Un solo control de período en listas, informes y drawers. `DateRangeFilter` (modal con calendario) se retiró.

### Props

| prop | type | required | default | notes |
|------|------|----------|---------|-------|
| `name` | `string` | ✅ | — | Tooltip y nombre accesible («Período: Este mes») |
| `value` | `Period \| null` | ✅ | — | ISO `{ from: "yyyy-MM-dd", to }` (`@/lib/date-presets`) |
| `onChange` | `(period: Period \| null) => void` | ✅ | — | `null` = «Quitar» |
| `presets` | `PeriodPreset[]` | ❌ | `[]` | `presetsOf([...ids])` de `PERIOD_PRESETS`; `REPORT_PERIOD_PRESETS` para informes |
| `clearable` | `boolean` | ❌ | `true` | Muestra «Quitar» |
| `icon` / `placeholder` / `align` / `className` | — | ❌ | — | `placeholder` = valor visible sin período |

### Uso

```tsx
import { PeriodPicker } from '@/components/shared'
import { datesOf, periodOf, presetsOf, REPORT_PERIOD_PRESETS } from '@/lib/date-presets'

const PRESETS = presetsOf(REPORT_PERIOD_PRESETS)

// Pantalla con Date (react-day-picker / zod): periodOf / datesOf en el borde
<PeriodPicker name="Período" value={periodOf(range)} presets={PRESETS} clearable={false}
  onChange={(p) => p && setRange(datesOf(p))} />
```

### Comportamiento

- **Botón:** `CommandButton` (icono + valor). El valor es el preset que coincide o el rango corto («1 ene – 26 nov 2026»).
- **Panel:** popover `PeriodPanel`, el mismo cuerpo que el filtro `date` del menú de filtros de las listas:
  - presets como radios (un clic aplica y cierra);
  - Desde/Hasta;
  - «Quitar» / «Aplicar».
- **Cierre:** cerrar aplica el borrador; Esc lo descarta. Un rango a medio llenar se aplica como un solo día, y uno invertido se ordena.
- **Comparación (informes):** `comparisonPresets(period)` da «Período anterior» (misma duración, justo antes) y «Mismo período del año anterior».
- **Fecha:** los presets usan el día en Chile según el reloj del servidor (`businessTodayDate()`, ADR-0272). Para el período inicial de un informe, usar `useServerDate`.

---

## Implementaciones encontradas — estado actual

| Archivo | Patrón usado | ✅/⚠️ | Problema |
|---------|-------------|--------|----------|
| `PeriodValidationDateInput.tsx` | Componente base | ✅ | — |
| `DatePicker.tsx` | Primitivo | ✅ | `h-10` solo válido standalone |
| `PeriodPicker.tsx` | Período (rango) | ✅ | — |
| checkout `Step1_CustomerDTE.tsx` | PeriodValidationDateInput | ✅ | — |
| checkout `Step3_Delivery.tsx` | PeriodValidationDateInput | ✅ | — |
| `JournalEntryForm.tsx` | Custom inline | ⚠️ | locale faltante (ya corregido), acción directa en vez de hook |
| `TransferModal.tsx` | Custom inline (`<div>` no `<Button>`) | ⚠️ | `h-8`, locale faltante, div en vez de button |
| `DateRangeSelector.tsx` (finance) | Range legacy | ⚠️ | Sin clear button, `w-[300px]` fijo |

---

## Reglas de estandarización

### DO

```tsx
// ✅ Fecha en formulario — siempre PeriodValidationDateInput
<PeriodValidationDateInput
  date={field.value}
  onDateChange={field.onChange}
  label="Fecha"
  validationType="accounting"
/>

// ✅ Período — siempre PeriodPicker
<PeriodPicker name="Período" value={period} onChange={setPeriod} presets={presetsOf(REPORT_PERIOD_PRESETS)} />
```

### DON'T

```tsx
// ❌ Custom Popover+Calendar inline en formularios
<Popover>
  <PopoverTrigger asChild>
    <Button className="h-auto py-2">  {/* rompe altura estándar */}
      <CalendarIcon /> {date ? format(date, "PPP") : "Seleccione"}
    </Button>
  </PopoverTrigger>
  <PopoverContent>
    <Calendar ... />  {/* sin locale={es} */}
  </PopoverContent>
</Popover>

// ❌ DatePicker.tsx dentro de LabeledContainer sin ajustar height
<LabeledContainer label="Fecha">
  <DatePicker date={date} onDateChange={setDate} />  {/* h-10 → rompe alineación */}
</LabeledContainer>

// ❌ validateAccountingPeriod action para validar periodo (usar hook)
const check = await validateAccountingPeriod(dateStr)  // ❌
const { isClosed } = usePeriodValidation()             // ✅

// ❌ DateRangeSelector legacy
import { DateRangeSelector } from '@/features/finance/components/DateRangeSelector'  // ❌ legacy
import { PeriodPicker } from '@/components/shared'  // ✅
```

---

## Tabla de invariantes

| Invariante | Valor correcto |
|-----------|----------------|
| Trigger height en formulario | `h-6 p-0` |
| Locale Calendar | `locale={es}` siempre |
| Formato display single date | `"PPP"` con `{ locale: es }` |
| Formato display range | `"LLL dd, y"` con `{ locale: es }` |
| Formato envío backend | `"yyyy-MM-dd"` (formato ISO) |
| Validación periodo | `usePeriodValidation` hook — nunca action directa |
| Ícono en formulario | `CalendarIcon` dentro del Button (no en `icon=` de LabeledContainer) |
| Placeholder estándar | `"Seleccionar fecha"` |

---

## Relación con otros contratos

- [component-input.md → LabeledContainer](./component-input.md#labeledcontainer) — wrapper fieldset usado por `PeriodValidationDateInput`
- [component-selectors.md → Trigger display](./component-selectors.md) — mismo patrón de altura `min-h-[1.5rem]`
