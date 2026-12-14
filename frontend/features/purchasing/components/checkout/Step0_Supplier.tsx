"use client"

import { useState, useEffect } from "react"
import { Building2, AlertCircle } from "lucide-react"
import { FormStack, StepHeader, ContactCardGrid, fadeInClass } from "@/components/shared"
import { AdvancedWorkOrderSelector } from "@/components/selectors/AdvancedWorkOrderSelector"
import { purchasingApi } from "../../api/purchasingApi"
import { cn } from "@/lib/utils"

export interface Step0_SupplierProps {
    selectedSupplierId: string | null
    setSelectedSupplierId: (id: string | null) => void
    setSelectedSupplierName: (name: string) => void
    setSelectedSupplierRut?: (rut: string) => void
    selectedWorkOrderId: string | null
    setSelectedWorkOrderId: (id: string | null) => void
}

export function Step0_Supplier({
    selectedSupplierId,
    setSelectedSupplierId,
    setSelectedSupplierName,
    setSelectedSupplierRut,
    selectedWorkOrderId,
    setSelectedWorkOrderId
}: Step0_SupplierProps) {
    const [loading, setLoading] = useState(false)

    useEffect(() => {
        const fetchDefaultSupplier = async () => {
            if (!selectedSupplierId) {
                setLoading(true)
                try {
                    // Fetch contacts filtered by default vendor flag
                    const suppliers = await purchasingApi.getDefaultSupplier()
                    if (suppliers && suppliers.length > 0) {
                        const defaultSupplier = suppliers[0] as { id: number; name: string; tax_id?: string }
                        setSelectedSupplierId(defaultSupplier.id.toString())
                        setSelectedSupplierName(defaultSupplier.name)
                        if (defaultSupplier.tax_id) setSelectedSupplierRut?.(defaultSupplier.tax_id)
                    }
                } catch (error) {
                    console.error("Failed to fetch default supplier", error)
                } finally {
                    setLoading(false)
                }
            }
        }
        fetchDefaultSupplier()
    }, [selectedSupplierId, setSelectedSupplierId, setSelectedSupplierName, setSelectedSupplierRut])

    return (
        <FormStack>
            <StepHeader 
                title="Seleccionar Proveedor" 
                description="Busque un proveedor por nombre o RUT para asociar a esta compra." 
                icon={Building2} 
                rightContent={
                    <AdvancedWorkOrderSelector
                        label="Orden de Trabajo (Opcional)"
                        value={selectedWorkOrderId}
                        onChange={setSelectedWorkOrderId}
                        className="w-[300px]"
                        hint="Seleccione una OT si desea vincular esta compra manualmente a un trabajo de producción."
                    />
                }
            />

            <FormStack>
                <ContactCardGrid
                    selectedId={selectedSupplierId}
                    onSelect={(contact) => {
                        setSelectedSupplierId(contact.id.toString())
                        setSelectedSupplierName(contact.name)
                        if (contact.tax_id) setSelectedSupplierRut?.(contact.tax_id)
                    }}
                    contactType="SUPPLIER"
                    creatable
                    placeholder="Buscar por Nombre, RUT o Email..."
                />


                {!selectedSupplierId && !loading && (
                    <div className={cn("flex items-center gap-2 text-sm text-warning-text font-medium py-2 px-3 bg-warning/10 rounded-md border border-warning/10", fadeInClass({ from: "top" }))}>
                        <AlertCircle className="h-4 w-4" />
                        Debe seleccionar un proveedor para proceder.
                    </div>
                )}
            </FormStack>
        </FormStack>
    )
}
