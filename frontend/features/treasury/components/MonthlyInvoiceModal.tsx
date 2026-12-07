"use client"

import { useState, useEffect } from "react"
import { BaseModal, CancelButton, DocumentAttachmentDropzone, FormFooter, LabeledInput, LabeledSelect, PeriodValidationDateInput, SubmitButton, fadeInClass, FormStack, FormGrid } from '@/components/shared'
import { FileSpreadsheet } from "lucide-react"
import { toast } from "sonner"
import { useServerDate } from "@/hooks/useServerDate"
import { useMonthlyInvoice } from "@/features/treasury/hooks/useMonthlyInvoice"
import { useSuppliers } from "@/features/treasury/hooks/useSuppliers"
import { cn } from "@/lib/utils"

interface MonthlyInvoiceModalProps {
    open: boolean
    onOpenChange: (open: boolean) => void
}

export function MonthlyInvoiceModal({ open, onOpenChange }: MonthlyInvoiceModalProps) {
    const { dateString, year: serverYear, month: serverMonth } = useServerDate()
    const { suppliers } = useSuppliers()
    const { generateInvoice, isGenerating } = useMonthlyInvoice()

    const [supplierId, setSupplierId] = useState<string>("")
    const [month, setMonth] = useState<string>("")
    const [year, setYear] = useState<string>("")
    const [number, setNumber] = useState("")
    const [date, setDate] = useState("")
    const [attachment, setAttachment] = useState<File | null>(null)

    useEffect(() => {
        if (serverYear && serverMonth && dateString) {
            requestAnimationFrame(() => {
                setYear((current) => current || serverYear.toString())
                setMonth((current) => current || serverMonth.toString())
                setDate((current) => current || dateString)
            })
        }
    }, [serverYear, serverMonth, dateString])

    const handleSubmit = async () => {
        if (!supplierId) {
            toast.error("Seleccione un proveedor")
            return
        }

        if (!number) {
            toast.error("El número de factura es obligatorio")
            return
        }

        if (!attachment) {
            toast.error("Debe adjuntar el documento de la factura")
            return
        }

        try {
            const formData = new FormData()
            formData.append('supplier_id', supplierId)
            formData.append('month', month)
            formData.append('year', year)
            formData.append('number', number)
            formData.append('date', date)
            formData.append('document_attachment', attachment)

            await generateInvoice(formData)
            onOpenChange(false)
        } catch {
            // Error handled by hook
        }
    }

    return (
        <BaseModal
            size="md"
            open={open}
            onOpenChange={onOpenChange}
            icon={FileSpreadsheet}
            title="Generar Facturas de Liquidación"
            description={
                <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                    <span>Facturación Mensual</span>
                    <span className="opacity-30">|</span>
                    <span>Liquidación de Lotes</span>
                </div>
            }
            footer={
                <FormFooter
                    actions={
                        <>
                            <CancelButton onClick={() => onOpenChange(false)} className="rounded-sm text-xs font-bold border-primary/20 hover:bg-primary/5" />
                            <SubmitButton
                                loading={isGenerating}
                                onClick={handleSubmit}
                                className="rounded-sm text-xs font-bold"
                            >
                                {isGenerating ? "Procesando..." : "Generar y Finalizar"}
                            </SubmitButton>
                        </>
                    }
                />
            }
        >
            <div className={cn("py-2", fadeInClass({ zoom: true, duration: 500 }))}>
                <FormStack level="sections">
                    <FormGrid>
                        <FormGrid.Item span={2}>
                            <LabeledSelect
                                label="Proveedor de terminal de cobro"
                                value={supplierId}
                                onChange={setSupplierId}
                                options={suppliers.map(s => ({
                                    value: s.id.toString(),
                                    label: s.name
                                }))}
                            />
                        </FormGrid.Item>
                        <FormGrid.Item span={1}>
                            <LabeledSelect
                                label="Mes"
                                value={month}
                                onChange={setMonth}
                                options={[
                                    'Enero','Febrero','Marzo','Abril','Mayo','Junio',
                                    'Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'
                                ].map((name, i) => ({
                                    value: (i + 1).toString(),
                                    label: name
                                }))}
                            />
                        </FormGrid.Item>
                        <FormGrid.Item span={1}>
                            <LabeledSelect
                                label="Año"
                                value={year}
                                onChange={setYear}
                                options={[2024, 2025, 2026].map(y => ({
                                    value: y.toString(),
                                    label: y.toString()
                                }))}
                            />
                        </FormGrid.Item>
                    </FormGrid>

                    {/* Standardized Separator */}
                    <div className="flex items-center gap-2 pt-2 pb-2">
                        <div className="flex-1 h-px bg-border" />
                        <span className="text-3xs font-semibold uppercase tracking-widest text-muted-foreground">Datos del Documento</span>
                        <div className="flex-1 h-px bg-border" />
                    </div>

                    <FormStack>
                        <FormGrid>
                            <FormGrid.Item span={2}>
                                <LabeledInput
                                    label="N° de Factura"
                                    required
                                    placeholder="Ej: 84729"
                                    value={number}
                                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNumber(e.target.value)}
                                />
                            </FormGrid.Item>
                            <FormGrid.Item span={2}>
                                <PeriodValidationDateInput
                                    label="Fecha de Emisión"
                                    required
                                    date={date ? new Date(date + 'T12:00:00') : undefined}
                                    onDateChange={(d) => {
                                        if (!d) {
                                            setDate("")
                                            return
                                        }
                                        setDate(d.toISOString().split('T')[0])
                                    }}
                                    validationType="tax"
                                />
                            </FormGrid.Item>
                        </FormGrid>

                        <DocumentAttachmentDropzone
                            file={attachment}
                            onFileChange={setAttachment}
                            dteType="FACTURA"
                        />
                    </FormStack>
                </FormStack>
            </div>
        </BaseModal>
    )
}

export default MonthlyInvoiceModal
