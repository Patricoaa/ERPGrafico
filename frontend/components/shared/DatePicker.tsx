"use client"

import * as React from "react"
import { addDays, endOfMonth, format, startOfDay } from "date-fns"
import { es } from "date-fns/locale"
import { Calendar as CalendarIcon } from "lucide-react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { BaseModal } from "./BaseModal"
import { businessTodayDate } from "@/lib/business-date"

interface DatePickerProps {
    date?: Date
    onDateChange: (date?: Date) => void
    placeholder?: string
    className?: string
    disabled?: boolean
}

/** Fecha civil a `days` días de hoy. */
const dayFromToday = (days: number) => addDays(businessTodayDate(), days)

const presets = [
    { label: "Hoy", getValue: () => dayFromToday(0) },
    { label: "Mañana", getValue: () => dayFromToday(1) },
    { label: "+3 días", getValue: () => dayFromToday(3) },
    { label: "+7 días", getValue: () => dayFromToday(7) },
    { label: "Fin de mes", getValue: () => startOfDay(endOfMonth(businessTodayDate())) },
]

function formatDateKey(d: Date) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

export function DatePicker({
    date,
    onDateChange,
    placeholder = "Seleccionar fecha",
    className,
    disabled
}: DatePickerProps) {
    const [open, setOpen] = React.useState(false)
    const [tempDate, setTempDate] = React.useState<Date | undefined>(date)

    const handleOpenChange = React.useCallback((newOpen: boolean) => {
        if (newOpen) setTempDate(date)
        setOpen(newOpen)
    }, [date])

    const selectedKey = tempDate ? formatDateKey(tempDate) : null

    return (
        <>
            <Button
                variant="ghost"
                type="button"
                disabled={disabled}
                onClick={() => handleOpenChange(true)}
                className={cn(
                    "flex items-center gap-1 justify-start text-left text-sm text-foreground font-normal h-6",
                    "cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
                    className
                )}
            >
                <CalendarIcon className="h-4 w-4 shrink-0" />
                {date ? format(date, "PPP", { locale: es }) : <span className="text-sm text-muted-foreground/60">{placeholder}</span>}
            </Button>

            <BaseModal
                asDialog
                open={open}
                onOpenChange={handleOpenChange}
                centered={true}
                title={placeholder}
                description={tempDate ? (
                    <p className="text-center text-2xl font-bold text-primary">
                        {format(tempDate, "PPP", { locale: es })}
                    </p>
                ) : undefined}
                size="sm"
                hideScrollArea
                contentClassName="flex flex-col items-center pb-6"
                footer={
                    <>
                        <Button type="button" variant="outline" onClick={() => handleOpenChange(false)} className="flex-1 h-control-lg">
                            Cancelar
                        </Button>
                        <Button type="button" onClick={() => { onDateChange(tempDate); setOpen(false) }} className="flex-1 h-control-lg">
                            Aceptar
                        </Button>
                    </>
                }
            >
                <div className="flex justify-center">
                    <Calendar
                        mode="single"
                        selected={tempDate}
                        onSelect={setTempDate}
                        locale={es}
                        captionLayout="dropdown"
                        startMonth={new Date(businessTodayDate().getFullYear() - 10, 0)}
                        endMonth={new Date(businessTodayDate().getFullYear() + 10, 11)}
                    />
                </div>

                <div className="flex flex-wrap gap-2 justify-center">
                    {presets.map((preset) => {
                        const val = preset.getValue()
                        const key = formatDateKey(val)
                        return (
                            <Button
                                key={preset.label}
                                variant={selectedKey === key ? "default" : "outline"}
                                type="button"
                                onClick={() => setTempDate(val)}
                                className={cn(
                                    "px-3 py-1.5 rounded-md text-xs font-medium transition-all border cursor-pointer shadow-none",
                                    "hover:bg-accent hover:border-primary/30 active:scale-95",
                                    selectedKey === key
                                        ? "bg-primary/10 border-primary text-primary"
                                        : "bg-background border-input text-foreground"
                                )}
                            >
                                {preset.label}
                            </Button>
                        )
                    })}
                </div>
            </BaseModal>
        </>
    )
}