# Drawer de conteo de inventario: líneas elegidas por el usuario

Aprobado el 2026-12-04.

**Intención.** El usuario arma el conteo con las líneas que quiere contar.

**Alcance**
- Quitar el encabezado «Líneas de conteo» (y con él su línea separadora).
- «Igualar a stock teórico» pasa del pie a la barra del buscador.
- Un conteo nuevo empieza vacío (antes cargaba el stock > 0 de la bodega).
- Agregar un producto, quitar una línea y «Añadir todos los almacenables» (activos, con control
  de inventario, incluidos los de stock 0, sin duplicar).
- Corregir `expected number, received string`: la API entrega los decimales como texto; se
  convierten al recibirlos en `inventoryApi`.

**Enfoques.** A (elegido): agregar/quitar se persiste al instante; el servidor toma stock teórico
y costo en ese momento; las cantidades contadas se siguen guardando con «Guardar».
B (descartado): todo local hasta «Guardar»; obliga al navegador a calcular stock por bodega y a
manejar líneas sin id.

**No incluye** cambios al ajuste contable ni a la lista de conteos.

**Libre para quien implemente:** nombres de endpoints y selector de producto a usar.
