import type { LineDocumentType } from '../components/shared/ProductionLinesTable'
import type { WorkOrderMaterial } from '../types'

/** A persisted material as a row of ProductionLinesTable. */
export const lineValuesOf = (m: WorkOrderMaterial) => ({
    key: String(m.id),
    productId: String(m.component),
    productName: m.component_name,
    qty: String(m.quantity_planned),
    uomId: String(m.uom),
    uomName: m.uom_name,
    supplierId: m.supplier ? String(m.supplier) : null,
    supplierName: m.supplier_name ?? '',
    netPrice: m.unit_price ? String(Math.round(Number(m.unit_price))) : '',
    documentType: (m.document_type ?? 'FACTURA') as LineDocumentType,
})
