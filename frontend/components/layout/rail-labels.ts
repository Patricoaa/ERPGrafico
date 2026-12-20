/**
 * Etiquetas cortas del riel (ADR-0235). El título de la página y el buscador siguen usando el
 * nombre completo; aquí solo se acorta lo que no cabe en el panel o repite a su grupo.
 */
const SHORT: Record<string, string> = {
    "Categorías de Productos": "Categorías",
    "Unidades de Medida": "Unidades de medida",
    "Atributos de Variantes": "Atributos",
    "Almacenes y Ubicaciones": "Almacenes",
    "Ajustes y Transferencias Manuales": "Ajustes manuales",
    "Registro de Compras y Ventas": "Registro SII (RCV)",
    "Documentos Tributarios": "Doc. tributarios",
    "Despachos y Devoluciones": "Despachos",
    "Recepciones y Devoluciones": "Recepciones",
    "Movimientos de Tesorería": "Movimientos",
    "Cuentas de Tesorería": "Cuentas",
    "Operaciones de Tesorería": "Operaciones",
    "Control Presupuestario": "Presupuestos",
    "Versus Presupuestario": "Versus",
    "Historial de Asignaciones": "Asignaciones",
    "Distribución de Utilidades": "Utilidades",
}

/** El grupo y su primera vista se llaman igual: se nombran distinto. */
const CATALOG = "Catálogo de Productos"

export function railLabel(label: string, isGroup: boolean): string {
    if (label === CATALOG) return isGroup ? "Catálogo" : "Productos"
    return SHORT[label] ?? label
}
