import { defineEntity, formatMoneyValue } from "@/components/entity-view"
import { fiscalMatchStatusValue, type PartState } from "@/lib/fiscal-match"
import type { FiscalMatchListItem } from "../types/fiscalMatch"
import { fiscalMatchPart, fiscalMatchType, type FiscalMatchPartValue } from "./fiscalMatchPart.kind"
import { DIRECTION_OPTIONS, FISCAL_MATCH_DTE_OPTIONS } from "../fiscalMatchFilters"

/** Nombre corto del tipo de documento, como en la página: «Boleta 39», «Factura 33». */
const DTE_SHORT: Record<number, string> = {
    33: "Factura",
    34: "Factura exenta",
    39: "Boleta",
    41: "Boleta exenta",
    46: "Factura de compra",
    48: "Comprobante",
    56: "Nota de débito",
    61: "Nota de crédito",
}

const RCV_FOLIOS_SHOWN = 2

/** «Boleta 39», «Factura 33»; null si el tipo no tiene nombre corto. */
export function dteShortLabel(dteType: number | null): string | null {
    const short = dteType === null ? undefined : DTE_SHORT[dteType]
    return short ? `${short} ${dteType}` : null
}

/** Identidad de la fila: el folio del documento ERP; en un grupo huérfano, los folios del SII. */
export function groupCode(row: FiscalMatchListItem): string {
    if (row.invoice) return row.invoice.display_id
    const folios = row.rcv_documents.map((d) => d.folio)
    if (folios.length === 0) return "Sin documento"
    return `Folio ${folios.slice(0, RCV_FOLIOS_SHOWN).join(", ")}${folios.length > RCV_FOLIOS_SHOWN ? ", …" : ""}`
}

const sameAmount = (a: string | null, b: string | null): boolean => a !== null && b !== null && Number(a) === Number(b)

export const erpPart = (row: FiscalMatchListItem): FiscalMatchPartValue => ({ state: row.erp_state, amount: row.erp_amount })

/** TUU puede diferir por el tipo de documento y no por el monto: en advertencia siempre se destaca. */
export const tuuPart = (row: FiscalMatchListItem): FiscalMatchPartValue => ({
    state: row.tuu_state,
    amount: row.tuu_amount,
    emphasis: row.tuu_state === "DIFF" ? "alert" : sameAmount(row.tuu_amount, row.erp_amount) ? "match" : undefined,
})

/** SII: con el mismo monto que el ERP, la advertencia es del RUT y el monto no se destaca. */
export const rcvPart = (row: FiscalMatchListItem): FiscalMatchPartValue => ({
    state: row.rcv_state,
    amount: row.rcv_amount,
    emphasis: sameAmount(row.rcv_amount, row.erp_amount) ? "match" : row.rcv_state === "DIFF" ? "alert" : undefined,
})

/** «SII», «TUU» o «SII y TUU»: las partes externas en ese estado. */
const externalParts = (row: FiscalMatchListItem, state: PartState): string =>
    [row.rcv_state === state && "SII", row.tuu_state === state && "TUU"].filter(Boolean).join(" y ")

function diffReason(row: FiscalMatchListItem): string {
    // El detalle del pago TUU (otro tipo u otro monto que su cobro) no viene en la lista.
    if (row.rcv_state !== "DIFF") return "Revisar pago TUU"
    if (row.erp_amount === null || row.rcv_amount === null) return "Revisar registro del SII"
    const gap = Math.abs(Number(row.rcv_amount) - Number(row.erp_amount))
    return gap === 0 ? "RUT distinto en el SII" : `SII difiere en ${formatMoneyValue(gap)}`
}

function pendingReason(row: FiscalMatchListItem): string | null {
    if (row.erp_state === "PENDING") return row.invoice ? "Documento en borrador" : "Esperando ERP"
    const parts = externalParts(row, "PENDING")
    return parts ? `Esperando ${parts}` : null
}

/** El motivo concreto del estado del grupo; `null` = basta el nombre del estado. */
export function matchReason(row: FiscalMatchListItem): string | null {
    switch (row.status) {
        case "DIFF":
            return diffReason(row)
        case "AMBIGUOUS": {
            const parts = externalParts(row, "AMBIGUOUS")
            return parts ? `Varios candidatos en ${parts}` : null
        }
        case "MISSING_EXTERNAL": {
            const parts = externalParts(row, "MISSING")
            return parts ? `Falta en ${parts}` : null
        }
        case "PENDING":
            return pendingReason(row)
        default:
            return null
    }
}

const dteName = (row: FiscalMatchListItem): string | null => (row.dte_type === null ? null : DTE_SHORT[row.dte_type] ?? `DTE ${row.dte_type}`)
const directionLabel = (row: FiscalMatchListItem): string => (row.direction === "purchase" ? "Compra" : "Venta")

const fixed = { sortable: false } as const

/** Grupo de cuadre: documento ERP ↔ pagos TUU ↔ registro RCV del SII (ADR-0141). */
export const fiscalMatchEntity = defineEntity<FiscalMatchListItem>()((f) => ({
    label: "tax.fiscalmatch",
    fields: {
        code: f.code(groupCode, { ...fixed, label: "Documento" }),
        type: fiscalMatchType(f, dteName, { ...fixed, label: "Tipo" }),
        /** Con ventas y compras juntas, el tipo dice cuál es cada una. */
        typeAndDirection: fiscalMatchType(f, (r) => [dteName(r), directionLabel(r)].filter(Boolean).join(" · "), { ...fixed, label: "Tipo" }),
        direction: f.text(directionLabel, { ...fixed, label: "Dirección", tone: "secondary" }),
        issueDate: f.date("issue_date", { label: "Fecha", orderBy: "issue_date" }),
        status: f.status((r) => fiscalMatchStatusValue(r.status, matchReason(r) ?? r.status_display), {
            label: "Estado",
            header: "Qué revisar",
            orderBy: "status",
            align: "start",
            emphasis: "exception",
        }),
        erp: fiscalMatchPart(f, erpPart, { ...fixed, label: "ERP" }),
        tuu: fiscalMatchPart(f, tuuPart, { ...fixed, label: "TUU" }),
        rcv: fiscalMatchPart(f, rcvPart, { ...fixed, label: "SII" }),
    },
    // ADR-0158 §3. Sin `direction` ni `status` en la URL valen ventas y «necesita atención»
    // (`withDefaultFilters`); las opciones de estado llevan los conteos (`filterOptions`).
    query: {
        sort: { fields: ["issueDate", "status"], default: "-issueDate" },
        search: { placeholder: "Buscar por folio, RUT o monto…" },
        filters: {
            direction: { field: "direction", control: "single", options: DIRECTION_OPTIONS },
            status: { field: "status", control: "single", options: "remote" },
            dte_type: { label: "Tipo de documento", control: "single", options: FISCAL_MATCH_DTE_OPTIONS },
            issue_date: { field: "issueDate", control: "date", paramFrom: "date_from", paramTo: "date_to" },
        },
        views: [
            { id: "all", label: "Todos" },
            { id: "sales", label: "Ventas", filters: { direction: "sale" } },
            { id: "purchases", label: "Compras", filters: { direction: "purchase" } },
        ],
    },
}))

type FiscalMatchFieldId = keyof typeof fiscalMatchEntity.fields

/** Una sola etiqueta por fila (el motivo) y los montos en columnas: receta de documento (ADR-0206). */
const viewsFor = (type: "type" | "typeAndDirection", parts: readonly FiscalMatchFieldId[]) =>
    fiscalMatchEntity.views({
        table: { columns: ["code", type, "issueDate", "status", ...parts], primary: "code" },
        card: {
            // El riel resuelve su tono por nombre de estado: se pasa el intent, no el estado del grupo.
            rail: { status: (r) => fiscalMatchStatusValue(r.status).intent.toUpperCase() },
            title: "code",
            subtitle: [type, "issueDate"],
            highlights: ["status"],
            body: { kind: "metrics", fields: parts },
            muted: (r) => r.status === "EXCLUDED",
        },
    })

/** Layout según la dirección filtrada: en compras TUU nunca aplica y no se muestra. */
export const fiscalMatchViews = {
    sale: viewsFor("type", ["erp", "tuu", "rcv"]),
    purchase: viewsFor("type", ["erp", "rcv"]),
    all: viewsFor("typeAndDirection", ["erp", "tuu", "rcv"]),
}
