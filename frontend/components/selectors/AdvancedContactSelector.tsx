"use client"

import { useState, useEffect } from "react"
import { Check, User, Building2, Plus, ChevronDown } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import {
    Popover,
    PopoverAnchor,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover"
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from "@/components/ui/tooltip"
import { useDebounce } from "@/hooks/useDebounce"
import { formatRUT } from "@/lib/utils/format"
import { useContactSearch, useSingleContact } from "@/features/contacts/hooks/useContactSearch"

import { type Contact } from "@/types/entities"
import { CardSkeleton, EmptyState, LabeledContainer, SelectorTrigger } from '@/components/shared'
import { SearchBar } from '@/components/selectors/ProductGridPicker'
import React, { Suspense } from "react"

const ContactDrawer = React.lazy(() => import("@/features/contacts/components/ContactDrawer"))

interface AdvancedContactSelectorProps {
    value?: string | number | null
    onChange: (value: string | null) => void
    placeholder?: string
    contactType?: 'CUSTOMER' | 'SUPPLIER' | 'BOTH' | 'NONE'
    onSelectContact?: (contact: Contact) => void
    disabled?: boolean
    isPartnerOnly?: boolean
    label?: string
    error?: string
    required?: boolean
    className?: string
    icon?: React.ReactNode
    variant?: 'standalone' | 'inline'
    /** Accessible name for the inline trigger when no visible label is rendered. */
    ariaLabel?: string
    /** Offers «Quitar selección» in the popover; `onChange(null)`. */
    clearable?: boolean
}

export function AdvancedContactSelector({
    value,
    onChange,
    placeholder = "Seleccionar...",
    contactType,
    onSelectContact,
    disabled,
    isPartnerOnly,
    label,
    error,
    required,
    className,
    icon,
    variant = 'standalone',
    ariaLabel,
    clearable
}: AdvancedContactSelectorProps) {
    const [searchTerm, setSearchTerm] = useState("")
    const debouncedSearch = useDebounce(searchTerm, 500)
    const [selectedContact, setSelectedContact] = useState<Contact | null>(null)
    const [open, setOpen] = useState(false)
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)

    const shouldFetchSearch = open || searchTerm.length > 0
    const { contacts, loading: searchLoading } = useContactSearch({
        search: debouncedSearch,
        contactType: contactType === 'BOTH' ? undefined : contactType,
        isCustomer: contactType === 'CUSTOMER' ? true : undefined,
        isVendor: contactType === 'SUPPLIER' ? true : undefined,
        isPartnerOnly
    }, shouldFetchSearch)

    const { contact: singleContact } = useSingleContact(value || null)

    // Sync fetched single contact to local state
    useEffect(() => {
        if (singleContact && singleContact.id.toString() === value?.toString()) {
            requestAnimationFrame(() => setSelectedContact(singleContact))
        } else if (!value) {
            requestAnimationFrame(() => setSelectedContact(null))
        }
    }, [singleContact, value])

    const handleSelect = (contact: Contact) => {
        setSelectedContact(contact)
        onChange(contact.id.toString())
        if (onSelectContact) {
            onSelectContact(contact)
        }
        setOpen(false)
        setSearchTerm("")
    }

    const handleClear = () => {
        setSelectedContact(null)
        onChange(null)
        setOpen(false)
        setSearchTerm("")
    }

    const handleCreateSuccess = (contact?: Contact) => {
        if (contact) {
            handleSelect(contact)
            // Agregamos una búsqueda extra en el background para tenerlo en la lista la próxima vez
            setSearchTerm(contact.name)
        }
        setIsCreateModalOpen(false)
    }


    const trigger = (
            <PopoverTrigger asChild>
                <SelectorTrigger
                    hasValue={!!selectedContact}
                    placeholder={placeholder}
                    icon={variant === 'inline' ? icon : undefined}
                    variant={variant}
                    open={open}
                    disabled={disabled}
                    aria-label={variant === 'inline' ? ariaLabel : undefined}
                    showChevron={variant === 'inline' && !disabled}
                    chevronClassName={cn(variant === 'inline' && "h-3 w-3")}
                    className={cn(variant === 'inline' && className, variant === 'inline' && "px-2")}
                >
                    {selectedContact?.contact_type === 'COMPANY'
                        ? <Building2 className={cn("h-3.5 w-3.5 shrink-0", disabled ? "text-muted-foreground" : "text-primary")} />
                        : <User className={cn("h-3.5 w-3.5 shrink-0", disabled ? "text-muted-foreground" : "text-primary")} />
                    }
                    <span className="text-sm text-foreground truncate">{selectedContact?.name}</span>
                    <span className="text-3xs text-muted-foreground shrink-0 hidden sm:inline">
                        {selectedContact?.tax_id ? formatRUT(selectedContact.tax_id) : 'S/Rut'}
                    </span>
                </SelectorTrigger>
            </PopoverTrigger>
    )

    const content = (
            <PopoverContent
                className="w-[var(--radix-popover-trigger-width)] p-0"
                align="start"
            >
                <div className="p-2">
                    <div className="flex w-full items-center gap-2 mb-2">
                        <SearchBar
                            value={searchTerm}
                            onChange={setSearchTerm}
                            autoFocus
                            rightAction={
                                <TooltipProvider>
                                    <Tooltip>
                                        <TooltipTrigger asChild>
                                            <Button
                                                variant="outline"
                                                size="icon"
                                                className="h-control-md w-9 shrink-0 border-dashed border-primary/50 text-primary hover:bg-primary/10 hover:border-primary transition-colors"
                                                onClick={() => {
                                                    setOpen(false)
                                                    setIsCreateModalOpen(true)
                                                }}
                                            >
                                                <Plus className="h-4 w-4" />
                                            </Button>
                                        </TooltipTrigger>
                                        <TooltipContent>
                                            <p>Crear nuevo contacto</p>
                                        </TooltipContent>
                                    </Tooltip>
                                </TooltipProvider>
                            }
                        />
                    </div>
                    {clearable && value ? (
                        <Button type="button" variant="ghost" size="sm" className="mb-1 w-full text-xs text-muted-foreground" onClick={handleClear}>
                            Quitar selección
                        </Button>
                    ) : null}
                    <div className=" overflow-y-auto space-y-1">
                        {searchLoading ? (
                            <div className="p-2 space-y-1">
                                <CardSkeleton variant="compact" count={5} />
                            </div>
                        ) : contacts.length === 0 ? (
                            <EmptyState
                                context="search"
                                variant="compact"
                                title={searchTerm ? "No se encontraron contactos" : "Escriba para buscar"}
                                description={searchTerm ? "Use el botón + para crear un nuevo contacto." : undefined}
                            />
                        ) : (
                            contacts.map((contact) => (
                                <div
                                    key={contact.id}
                                    className={cn(
                                        "relative flex cursor-pointer select-none items-center rounded-sm px-2 py-2 text-sm outline-none hover:bg-accent hover:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
                                        selectedContact?.id === contact.id && "bg-accent"
                                    )}
                                    onClick={() => handleSelect(contact)}
                                >
                                    <div className="flex items-center gap-3 w-full overflow-hidden">
                                        <div className="flex-shrink-0">
                                            {contact.contact_type === 'COMPANY' ? (
                                                <Building2 className="h-4 w-4 text-muted-foreground" />
                                            ) : (
                                                <User className="h-4 w-4 text-muted-foreground" />
                                            )}
                                        </div>
                                        <div className="flex flex-col overflow-hidden">
                                            <span className="truncate font-medium">{contact.name}</span>
                                            <span className="text-xs text-muted-foreground truncate">
                                                {contact.tax_id ? formatRUT(contact.tax_id) : 'S/Rut'}
                                            </span>
                                        </div>
                                        {selectedContact?.id === contact.id && (
                                            <Check className="ml-auto h-4 w-4 opacity-100 flex-shrink-0" />
                                        )}
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            </PopoverContent>
    )

    return (
        <>
            <Popover open={open} onOpenChange={setOpen}>
                {variant === 'standalone' ? (
                    <PopoverAnchor asChild>
                        <div className="w-full">
                            <LabeledContainer
                                label={label}
                                required={required}
                                error={error}
                                disabled={disabled}
                                className={className}
                                icon={icon}
                                suffix={!disabled ? <ChevronDown className="h-4 w-4 opacity-50" /> : undefined}
                            >
                                {trigger}
                            </LabeledContainer>
                        </div>
                    </PopoverAnchor>
                ) : (
                    trigger
                )}
                {content}
            </Popover>


            {isCreateModalOpen && (
                <Suspense fallback={<div />}>
                    <ContactDrawer
                        open={isCreateModalOpen}
                        onOpenChange={setIsCreateModalOpen}
                        onSuccess={handleCreateSuccess}
                        contact={null}
                    />
                </Suspense>
            )}
        </>
    )
}
