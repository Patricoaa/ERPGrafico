"use client"

import { Check, type LucideIcon } from "lucide-react"
import * as LucideIcons from "lucide-react"
import { LabeledContainer, SelectorTrigger } from "@/components/shared"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"

const ICON_OPTIONS = [
    // Imprenta y Diseño
    { name: "Printer", label: "Impresora" },
    { name: "Palette", label: "Diseño/Arte" },
    { name: "PenTool", label: "Vector/Pluma" },
    { name: "Image", label: "Imagen" },
    { name: "Layers", label: "Capas" },
    { name: "Scissors", label: "Corte" },
    { name: "Ruler", label: "Regla/Medida" },
    { name: "Stamp", label: "Sello/Timbre" },
    { name: "FileText", label: "Papelería" },
    { name: "Copy", label: "Fotocopia" },
    { name: "Scan", label: "Escáner" },

    // Editorial y Librería
    { name: "Book", label: "Libro" },
    { name: "BookOpen", label: "Catálogo" },
    { name: "Newspaper", label: "Prensa" },
    { name: "Feather", label: "Escritura" },
    { name: "StickyNote", label: "Notas" },
    { name: "Library", label: "Biblioteca" },

    // Bazar y Hogar
    { name: "ShoppingBag", label: "Bolsa" },
    { name: "Store", label: "Tienda" },
    { name: "Gift", label: "Regalo" },
    { name: "Tag", label: "Etiqueta" },
    { name: "Utensils", label: "Cocina" },
    { name: "Coffee", label: "Café" },
    { name: "Armchair", label: "Mobiliario" },
    { name: "Lightbulb", label: "Iluminación" },
    { name: "Box", label: "Caja" },

    // Higiene y Limpieza
    { name: "Sparkles", label: "Limpieza" },
    { name: "Droplets", label: "Líquidos" },
    { name: "Recycle", label: "Reciclaje" },
    { name: "Trash", label: "Residuos" },
    { name: "SprayCan", label: "Aerosol" },

    // General / Tecnología
    { name: "Package", label: "Paquete" },
    { name: "Truck", label: "Despacho" },
    { name: "Monitor", label: "Pantalla" },
    { name: "Smartphone", label: "Celular" },
    { name: "Laptop", label: "Laptop" },
    { name: "Headphones", label: "Audio" },
    { name: "Keyboard", label: "Periféricos" },
    { name: "Wifi", label: "Internet" },
]

export function RichIconSelector({ value, onChange, label, error, required }: { value: string, onChange: (val: string) => void, label?: string, error?: string, required?: boolean }) {
    const SelectedIcon = (LucideIcons as unknown as Record<string, LucideIcon>)[value] || LucideIcons.Package
    const selectedLabel = ICON_OPTIONS.find(i => i.name === value)?.label || value

    return (
        <LabeledContainer label={label} error={error} required={required}>
            <Popover>
                <PopoverTrigger asChild>
                    <SelectorTrigger
                        hasValue
                        placeholder="Seleccionar..."
                        className="h-6! !py-0 px-3"
                    >
                        <SelectedIcon className="h-4 w-4" />
                        <span className="text-sm text-foreground">{selectedLabel}</span>
                    </SelectorTrigger>
                </PopoverTrigger>
                <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
                    <div className="p-2">
                        <div className="flex items-center px-3 border rounded-md mb-2 bg-background">
                            <LucideIcons.Search className="mr-2 h-4 w-4 shrink-0 opacity-50" />
                            <Input
                                className="border-0 shadow-none focus-visible:ring-0 bg-transparent px-0"
                                placeholder="Buscar icono..."
                                onChange={(e) => {
                                    const val = e.target.value.toLowerCase()
                                    const inputs = document.querySelectorAll('.icon-item')
                                    inputs.forEach((el) => {
                                        if (el.textContent?.toLowerCase().includes(val)) {
                                            (el as HTMLElement).style.display = 'flex'
                                        } else {
                                            (el as HTMLElement).style.display = 'none'
                                        }
                                    })
                                }}
                            />
                        </div>
                        {/* typography-allow: meta - popover content max-height */}
                        <div className="h-[250px] overflow-y-auto p-1 grid grid-cols-2 gap-1">
                            {ICON_OPTIONS.map((item) => {
                                const Icon = (LucideIcons as unknown as Record<string, LucideIcon>)[item.name] || LucideIcons.Package
                                const isSelected = value === item.name
                                return (
                                    <div
                                        key={item.name}
                                        className={cn(
                                            "icon-item relative flex cursor-pointer select-none items-center rounded-sm px-2 py-2 text-sm outline-none hover:bg-accent hover:text-accent-foreground",
                                            isSelected && "bg-accent"
                                        )}
                                        onClick={() => {
                                            onChange(item.name)
                                            document.body.click()
                                        }}
                                    >
                                        <Icon className="h-4 w-4 shrink-0 mr-2" />
                                        <span className="flex-1 truncate text-xs">{item.label}</span>
                                        {isSelected && <Check className="ml-auto h-4 w-4 opacity-100" />}
                                    </div>
                                )
                            })}
                        </div>
                    </div>
                </PopoverContent>
            </Popover>
        </LabeledContainer>
    )
}
