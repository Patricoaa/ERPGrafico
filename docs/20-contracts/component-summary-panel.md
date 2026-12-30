---
layer: 20-contracts
doc: component-summary-panel
status: beta
owner: frontend-team
last_review: 2026-12-30
---

# SummaryPanel — panel derecho de resumen

Superficie única (encabezado · líneas · total · acciones) para el carrito del POS y la lista de la
calculadora de costos. Import: `@/components/shared`.

## Piezas

| Pieza | Función |
|---|---|
| `SummaryPanelLayout` | Reparto de pantalla `main` (catálogo) + `summary` (este panel): 12 columnas, 7/5 desde `lg`, apilado debajo. POS y calculadora lo usan los dos, así sus paneles miden siempre lo mismo. |
| `SummaryPanel` | Superficie (`bg-card`, borde, sin sombra). `label` nombra la región. |
| `SummaryPanelHeader` | Título + contador ("N ítems") + `leading` (p. ej. "Editar carrito") + `menu`. |
| `SummaryMenu` | Menú ⋮ declarativo. Entradas con `hidden`; si no queda ninguna, **no se dibuja**. Las destructivas van al final. `compact` para el menú de una línea; `label` nombra el producto. `singleAsIcon` cambia ⋮ por el icono de la entrada cuando queda una sola; si destruye algo, esa entrada debe pedir confirmación. |
| `SummaryLineList` / `SummaryLine` | Lista (`ul`/`li`) con estado vacío y de carga. Línea de 2 filas: nombre (hasta dos renglones) + total / cantidad · unidad · × precio · descuento · acciones, y debajo su aviso (`note`). En un panel angosto el precio va bajo el total. |
| `QuantityStepper` | Cantidad con − y +. Lo escrito se aplica con Enter o al salir; Escape lo descarta. «−» se detiene en 1. En un tope solo se atenúa el signo: el contorno queda entero. `label` es obligatorio. |
| `SummaryTotal` | Desglose siempre visible en una fila + total dominante (`text-3xl`) + nota corta. |
| `SummaryActions` / `SummaryActionRow` | Pie de acciones; `ratio="1:2"` para Atrás / Siguiente. |

## Reglas

- **Mismo tamaño en todos los consumidores**: el reparto catálogo/resumen se hace solo con `SummaryPanelLayout`;
  nada de anchos fijos (`w-[420px]`) ni grillas propias. El POS es la referencia.
- **Táctil primero**: ningún control depende de hover; todos miden `control-touch`.
- Una acción primaria por contexto (POS: *Venta rápida*; checkout: *Siguiente* → *Finalizar venta* en verde).
- **Un problema se explica una sola vez, donde se resuelve** ([ADR-0273](../10-architecture/adr/0273-avisos-del-carrito-en-la-linea.md)): si es de una
  línea, en su `note`, con el botón que lo corrige. El botón que bloquea se atenúa, apunta a ese aviso con
  `aria-describedby` y al pulsarlo lleva a la línea. `SummaryActions hint` queda para los motivos que no son de
  una línea. El motivo nunca va dentro de la etiqueta.
- Todo control de una línea nombra su producto (`Quitar Resma del carrito`).
- El rojo es para errores; un descuento va en texto normal.
- Quitar una línea se puede deshacer y el foco pasa a la que ocupa su lugar.
- El descuento global del POS es la última línea del carrito (`GlobalDiscountRow`), fija bajo la lista: se agrega,
  se edita y se quita ahí. El desglose no lo repite.
- El guardado del borrador es automático, sin botón "Guardar". Se muestra en el borde del botón del borrador
  (`DraftBar`, en la barra del POS), sin tocar su icono, que dice el paso o quién lo usa.
- **Continuar en otro equipo** (antes "Pagar en otra sesión") está disponible en todos los pasos, junto a las
  acciones principales, y exige confirmación: libera el carrito para editarlo desde otro equipo.

## Consumidores

POS (`features/pos/components/Cart.tsx`, `CartItem.tsx`) y `features/inventory/components/CostCalculatorModal.tsx`.
Promoción a shared con 2 consumidores: la calculadora no puede importar internals de `features/pos`.
