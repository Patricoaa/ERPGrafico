"use client"

/**
 * Draft material / outsourcing steps
 *
 * The same table as wizard steps 4 and 5 (ProductionLinesTable), backed by a plain array
 * instead of a persisted work order. Used by the POS manufacturing drawer, where the OT
 * doesn't exist yet: the drafts travel inside the sale line's `manufacturing_data` and the
 * backend applies them when it creates the OT.
 */

import { Banner } from '@/components/shared'
import { useActiveBom } from '../../hooks/useActiveBom'
import { ProductionLinesTable, type ProductionLineRow, type ProductionLineValues } from './ProductionLinesTable'

export interface DraftMaterial {
  product_id: number
  product_name: string
  quantity: string
  uom_id: number | null
  uom_name?: string | null
}

export interface DraftOutsourcedService {
  product_id: number
  product_name: string
  supplier_id: number
  supplier_name: string
  quantity: string
  uom_id: number | null
  uom_name?: string | null
  /** Net unit price, same convention as WorkOrderMaterial.unit_price. */
  unit_price: string
  document_type: 'FACTURA' | 'BOLETA'
}

interface DraftListProps<T> {
  items: T[]
  onChange: (next: T[]) => void
}

export function DraftMaterialsStep({ items, onChange, productId }: DraftListProps<DraftMaterial> & { productId?: string }) {
  // What the bill of materials already brings, so it is not planned twice.
  const { data: bom } = useActiveBom(productId)
  const bomLines = bom?.lines ?? []

  const rows = items.map((m, i): ProductionLineRow => ({
    key: String(i), canEdit: true, canDelete: true,
    productId: String(m.product_id), productName: m.product_name,
    qty: m.quantity, uomId: m.uom_id ? String(m.uom_id) : '', uomName: m.uom_name ?? '',
    supplierId: null, supplierName: '', netPrice: '', documentType: 'FACTURA',
  }))

  const save = (values: ProductionLineValues, key: string | null) => {
    const next: DraftMaterial = {
      product_id: Number(values.productId),
      product_name: values.productName,
      quantity: values.qty,
      uom_id: Number(values.uomId),
      uom_name: values.uomName,
    }
    onChange(key === null ? [...items, next] : items.map((m, i) => (String(i) === key ? next : m)))
  }

  return (
    <div className="flex flex-1 flex-col gap-4">
      {bomLines.length > 0 && (
        <Banner tone="neutral" title="La lista de materiales ya incluye">
          {bomLines.map((l) => `${l.component_name} (${Number(l.quantity)} ${l.uom_name ?? ''})`).join(', ')}
        </Banner>
      )}
      <div className="overflow-x-auto">
        <ProductionLinesTable
          kind="material"
          rows={rows}
          editable
          excludeProductId={productId}
          repeatedWarning={(id) => bomLines.some((l) => String(l.component) === id)
            ? 'Ya viene en la lista de materiales: lo que agregues se sumará.'
            : undefined}
          onSave={save}
          onDelete={(key) => onChange(items.filter((_, i) => String(i) !== key))}
        />
      </div>
    </div>
  )
}

export function DraftOutsourcingStep({ items, onChange }: DraftListProps<DraftOutsourcedService>) {
  const rows = items.map((s, i): ProductionLineRow => ({
    key: String(i), canEdit: true, canDelete: true,
    productId: String(s.product_id), productName: s.product_name,
    qty: s.quantity, uomId: s.uom_id ? String(s.uom_id) : '', uomName: s.uom_name ?? '',
    supplierId: String(s.supplier_id), supplierName: s.supplier_name,
    netPrice: String(Math.round(Number(s.unit_price))), documentType: s.document_type,
  }))

  const save = (values: ProductionLineValues, key: string | null) => {
    const next: DraftOutsourcedService = {
      product_id: Number(values.productId),
      product_name: values.productName,
      supplier_id: Number(values.supplierId),
      supplier_name: values.supplierName || `Proveedor #${values.supplierId}`,
      quantity: values.qty,
      uom_id: Number(values.uomId),
      uom_name: values.uomName,
      unit_price: values.netPrice,
      document_type: values.documentType,
    }
    onChange(key === null ? [...items, next] : items.map((s, i) => (String(i) === key ? next : s)))
  }

  return (
    <div className="overflow-x-auto">
      <ProductionLinesTable
        kind="outsourced"
        rows={rows}
        editable
        onSave={save}
        onDelete={(key) => onChange(items.filter((_, i) => String(i) !== key))}
      />
    </div>
  )
}
