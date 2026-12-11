---
id: 0206
title: Kind `stack` — una celda, una identidad
status: Proposed
date: 2026-12-11
author: frontend-team
---

# 0206 — Kind `stack` del núcleo de entity-view

**Relacionado:** ADR-0087 (entity-view; este ADR añade un kind al núcleo, Puerta B), `audit/tablas-clientview-analisis.html` (diagnóstico de las tablas).

## Contexto

Las tablas de los `*ClientView` declaran una columna por campo. Cada columna muestra un solo valor, así que los datos que califican a una misma fila (cliente y cantidad de una OT, categoría y SKU de un producto, email y teléfono de un contacto) ocupan columnas propias, todas con el mismo peso visual. El análisis de las pantallas reales del dev server encontró:

- Nombres recortados mientras columnas secundarias (SKU, categoría, código interno) reciben ancho completo.
- Texto repetido entre columnas (la OT mostraba `- OV-21` dentro de la descripción y de nuevo en la columna OV).
- Ninguna jerarquía: todos los valores usan el mismo tamaño y peso.

El núcleo no tiene un kind que agrupe varios datos de una fila bajo una identidad.

## Decisión

Se añade al núcleo el kind **`stack`**, con el constructor `f.stack`.

```ts
stack: { value: { primary: string; secondary?: string | null; meta?: string | null } | null; options: Record<never, never> }
```

- Render: `primary` en semibold; `secondary` y `meta` debajo, en `text-muted-foreground` y peso normal, unidos con " · ". Cada línea trunca con elipsis y deja el texto completo en el tooltip.
- Tiene renderer en línea (la celda principal va dentro de un enlace) y se ordena por `primary`.
- `format` (exportación, a11y) une las tres partes con " · ".
- `orderBy` del servidor se declara en el campo, igual que en cualquier otro kind.

**Cuándo usarlo.** Cuando los datos son de la misma naturaleza y califican a una identidad: título y cliente, nombre y categoría, email y teléfono, RUT y código interno.

**Cuándo no.** Un identificador con formato propio (folio, código) no se mezcla con una etiqueta: va en su columna `f.code`. Montos, fechas y estados tampoco entran en un stack: se comparan entre filas y necesitan su columna.

**Puerta B.** Lo usan 3 entidades de 3 features: `workOrderEntity` (production), `contactEntity` (contacts) y `productEntity` (inventory).

## Consecuencias

- Contactos pasan de 7 a 5 columnas y productos de 7 a 5. La OT mantiene sus 7, pero su primera línea absorbe cliente y cantidad, que antes no se veían en la tabla. Menos texto repetido y nombres completos.
- Las filas con stack miden unos 59 px frente a 45 px: caben menos filas por pantalla. Una tabla larga de datos numéricos no debe usarlo.
- `CORE_KINDS` en `lib/__tests__/entity-view.contract.test.ts` incorpora `stack`.
- Los campos originales (`name`, `sku`, `category`…) se conservan en la entidad: siguen sirviendo a filtros, agrupación, búsqueda y cards.

## Alternativas descartadas

- **Un kind de feature por entidad.** Triplicaría el mismo render y rompe la Puerta B, que pide promover lo que usan ≥3 entidades.
- **Columnas con `render` libre.** Es el escape opaco que prohíbe I13.
- **Stack con el folio** (probado en documentos tributarios): pierde la tipografía monoespaciada y se ve peor que el original. Por eso el folio queda siempre como columna propia.

## Pendiente

- Verificar el render de `stack` en las cards y el kanban (hoy solo se probó la tabla).
- Revisar el contraste de la línea secundaria en modo oscuro.
