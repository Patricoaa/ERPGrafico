"use client"

import { Plus, X } from "lucide-react"
import { FormGrid, FormStack, IconButton } from "@/components/shared"
import { AdvancedContactSelector, WarehouseSelector } from "@/components/selectors"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

interface VariantStorageDetailProps {
    name: string
    codes: string[]
    /** Error de cada código, por posición. */
    codeErrors: Record<number, string>
    warehouse: number | null
    supplier: number | null
    disabled?: boolean
    onCode: (index: number, code: string | null) => void
    onAddCode: () => void
    onWarehouse: (id: number | null) => void
    onSupplier: (id: number | null) => void
}

const toId = (value: string | null) => (value ? Number(value) : null)

/** Lo que una variante guarda aparte de su primer código: los otros códigos, la bodega y el proveedor. */
export function VariantStorageDetail({ name, codes, codeErrors, warehouse, supplier, disabled, onCode, onAddCode, onWarehouse, onSupplier }: VariantStorageDetailProps) {
    return (
        <FormGrid>
            <FormGrid.Item span={2}>
                <FormStack>
                    <span className="text-sm font-medium">Códigos de barras</span>
                    {codes.map((code, i) => (
                        // La posición es la identidad: un código se edita en su lugar.
                        <div key={i} className="space-y-1">
                            <div className="flex items-center gap-2">
                                <Input
                                    className="h-control-sm font-mono"
                                    aria-label={`Código ${i + 1} — ${name}`}
                                    aria-invalid={!!codeErrors[i]}
                                    placeholder="Escanea o escribe"
                                    value={code}
                                    disabled={disabled}
                                    onChange={(e) => onCode(i, e.target.value)}
                                />
                                <IconButton aria-label={`Quitar el código ${i + 1} de ${name}`} disabled={disabled} onClick={() => onCode(i, null)}>
                                    <X className="h-4 w-4" />
                                </IconButton>
                            </div>
                            {codeErrors[i] && <p role="alert" className="text-xs font-medium text-destructive">{codeErrors[i]}</p>}
                        </div>
                    ))}
                    {codes.length === 0 && <p className="text-sm text-muted-foreground">Sin códigos.</p>}
                    <div>
                        <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={onAddCode}>
                            <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden />Agregar código
                        </Button>
                    </div>
                </FormStack>
            </FormGrid.Item>
            <FormGrid.Item span={1}>
                <WarehouseSelector label="Bodega de recepción" value={warehouse} onChange={(v) => onWarehouse(toId(v))} allowNone disabled={disabled} />
            </FormGrid.Item>
            <FormGrid.Item span={1}>
                <AdvancedContactSelector label="Proveedor preferencial" value={supplier ?? ""} onChange={(v) => onSupplier(toId(v))} placeholder="Buscar proveedor..." disabled={disabled} />
            </FormGrid.Item>
        </FormGrid>
    )
}
