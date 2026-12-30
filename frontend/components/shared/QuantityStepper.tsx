"use client"

import { useRef, useState } from "react"
import { Minus, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { parseQuantityText, quantityText, roundQuantity } from "@/lib/quantity"
import { cn } from "@/lib/utils"

export interface QuantityStepperProps {
    value: number
    /** Si devuelve una promesa, se muestra la cantidad pedida hasta que se resuelve. */
    onChange: (quantity: number) => void | Promise<void>
    /** Qué se cuenta (nombre del producto): distingue los controles de una línea de los de otra. */
    label: string
    /** Máximo que alcanzan «+» y la flecha arriba. Escribir más se permite: decide quien recibe el cambio. */
    max?: number
    /** Con él la cantidad es un botón (teclado numérico táctil) en vez de un campo. */
    onEdit?: (quantity: number) => void
    invalid?: boolean
    /** `id` del aviso que explica la cantidad. */
    describedBy?: string
    /** `id` del control de la cantidad, para llevar el foco a él. */
    id?: string
}

const STEP_BUTTON = "size-control-lg rounded-none border-none shadow-none focus-visible:z-10 aria-disabled:cursor-not-allowed aria-disabled:bg-transparent aria-disabled:text-foreground/40"
const VALUE = "relative h-full w-14 @max-[29rem]:w-11 rounded-none border-x border-y-0 border-border bg-transparent p-0 text-center font-mono text-base font-bold tabular-nums shadow-none focus-visible:z-10 md:text-base"

/**
 * Cantidad con − y +. Lo escrito se aplica con Enter o al salir del campo y Escape lo descarta. «−» se detiene
 * en 1: para menos se escribe la fracción, y para sacar la línea está su botón de quitar.
 * Los topes usan `aria-disabled`, así el foco no se pierde al llegar a ellos.
 */
export function QuantityStepper({ value, onChange, label, max, onEdit, invalid = false, describedBy, id }: QuantityStepperProps) {
    // Lo pedido manda sobre `value` mientras se confirma: tres toques seguidos suman tres.
    const [requested, setRequested] = useState<number | null>(null)
    const [text, setText] = useState<string | null>(null)
    const lastRequest = useRef(0)
    const plusRef = useRef<HTMLButtonElement>(null)
    const current = requested ?? value

    const request = (quantity: number) => {
        if (quantity === current) return
        const turn = ++lastRequest.current
        const settle = () => { if (turn === lastRequest.current) setRequested(null) }
        setRequested(quantity)
        void Promise.resolve(onChange(quantity)).then(settle, settle)
    }

    const atMin = current <= 1
    const atMax = max !== undefined && roundQuantity(current + 1) > max
    const decrease = () => { if (!atMin) request(Math.max(1, roundQuantity(current - 1))) }
    const increase = () => { if (!atMax) request(roundQuantity(current + 1)) }

    const commit = () => {
        const quantity = text === null ? null : parseQuantityText(text)
        setText(null)
        if (quantity !== null) request(quantity)
    }

    const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
        if (event.key === "Enter") {
            event.preventDefault()
            // Sale del campo (y con eso aplica): el próximo escaneo no se escribe como cantidad.
            plusRef.current?.focus()
        } else if (event.key === "Escape" && text !== null) {
            event.stopPropagation()
            setText(null)
        } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            event.preventDefault()
            setText(null)
            if (event.key === "ArrowUp") increase()
            else decrease()
        }
    }

    return (
        <div className={cn(
            "flex h-control-lg shrink-0 items-center rounded-sm border border-foreground/50 bg-background text-foreground",
            invalid && "border-destructive ring-1 ring-destructive",
        )}>
            <Button type="button" variant="ghost" className={cn(STEP_BUTTON, "rounded-l-sm")} aria-label={`Quitar uno de ${label}`} aria-disabled={atMin} onClick={decrease}>
                <Minus className="size-4" aria-hidden />
            </Button>
            {onEdit ? (
                <Button
                    type="button"
                    variant="ghost"
                    id={id}
                    className={VALUE}
                    aria-label={`Cantidad de ${label}: ${quantityText(current)}. Editar`}
                    aria-describedby={describedBy}
                    onClick={() => onEdit(current)}
                >
                    {quantityText(current)}
                </Button>
            ) : (
                <Input
                    id={id}
                    inputMode="decimal"
                    autoComplete="off"
                    className={VALUE}
                    value={text ?? quantityText(current)}
                    aria-label={`Cantidad de ${label}`}
                    aria-invalid={invalid || undefined}
                    aria-describedby={describedBy}
                    onFocus={(event) => event.currentTarget.select()}
                    onChange={(event) => setText(event.target.value)}
                    onBlur={commit}
                    onKeyDown={handleKeyDown}
                />
            )}
            <Button ref={plusRef} type="button" variant="ghost" className={cn(STEP_BUTTON, "rounded-r-sm")} aria-label={`Agregar uno de ${label}`} aria-disabled={atMax} onClick={increase}>
                <Plus className="size-4" aria-hidden />
            </Button>
        </div>
    )
}
