"use client"

import { useDeviceContext } from "@/hooks/useDeviceContext"
import { AdvancedContactSelector } from "@/components/selectors/AdvancedContactSelector"
import { ContactCardGrid, FormStack } from "@/components/shared"
import type { Contact } from "@/types/entities"

interface Step1_CustomerProps {
    selectedCustomerId: string | null
    setSelectedCustomerId: (id: string | null) => void
    setSelectedCustomerName: (name: string) => void
    touchMode?: boolean
    isInline?: boolean
}

export function Step1_Customer({
    selectedCustomerId,
    setSelectedCustomerId,
    setSelectedCustomerName,
    touchMode,
    isInline,
}: Step1_CustomerProps) {
    const { isTouchPOS } = useDeviceContext()
    // Show grid in POS inline mode (touch-optimised), fall back to prop or device detection
    const showContactGrid = isInline ? true : (touchMode ?? isTouchPOS)

    const handleSelect = (contact: Contact) => {
        setSelectedCustomerId(contact.id.toString())
        setSelectedCustomerName(contact.name)
    }

    return (
        <FormStack>
            {/* Customer Selector */}
            {showContactGrid ? (
                <ContactCardGrid
                    selectedId={selectedCustomerId}
                    onSelect={handleSelect}
                    placeholder="Buscar por Nombre, RUT o Email..."
                    creatable
                />
            ) : (
                <AdvancedContactSelector
                    label="Seleccionar Cliente"
                    value={selectedCustomerId}
                    onChange={(id) => setSelectedCustomerId(id)}
                    onSelectContact={(contact) => setSelectedCustomerName(contact.name)}
                    placeholder="Buscar por Nombre, RUT o Email..."
                />
            )}
        </FormStack>
    )
}
