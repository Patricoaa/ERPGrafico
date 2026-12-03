"use client"

import { useEffect } from "react"
import { DataCell, MoneyDisplay, Section, StaleDataBanner } from "@/components/shared"
import { DocumentRefLink, DocumentSheet, SHEET_LEFT } from "@/features/documents"
import { useGlobalModalActions } from "@/components/providers/GlobalModalProvider"
import { useCheck } from '../hooks/useChecks'

interface CheckDrawerProps {
    id: number | null
    open: boolean
    onOpenChange: (open: boolean) => void
}

/**
 * Ficha documental del cheque (ADR-0083): contexto (monto, banco y número, emisión y
 * vencimiento, girador, OV asociada, notas) + relaciones (pago, depósito, protesto).
 */
export function CheckDrawer({ id, open, onOpenChange }: CheckDrawerProps) {
    const { check, isLoading, isError } = useCheck(id, open)
    const { setEntityDisplay } = useGlobalModalActions()

    useEffect(() => {
        if (check?.id && check.display_id) {
            setEntityDisplay('treasury.check', check.id, check.display_id)
        }
    }, [check?.id, check?.display_id, setEntityDisplay])

    return (
        <>
            {isError && check && <StaleDataBanner className="mx-4 mt-2" />}
            <DocumentSheet
                label="treasury.check"
                auditType="check"
                open={open}
                onOpenChange={onOpenChange}
                document={check ?? null}
                isLoading={isLoading}
                error={isError && !check ? new Error("No se pudo cargar el cheque.") : undefined}
                loadingLabel="Cargando cheque"
                status={check?.status ?? null}
                printable
                context={check ? [
                    { label: "Monto", value: <MoneyDisplay amount={parseFloat(check.amount)} inline weight="medium" /> },
                    { label: "Banco · N°", value: `${check.bank_name ?? '—'} · ${check.check_number}` },
                    {
                        label: "Emisión → vencimiento",
                        value: (
                            <span className="inline-flex items-center gap-1">
                                <DataCell.Date value={check.issue_date} size="xs" className={SHEET_LEFT} />
                                <span aria-hidden>→</span>
                                <DataCell.Date value={check.due_date} size="xs" className={SHEET_LEFT} />
                            </span>
                        ),
                    },
                ] : []}
                sections={check ? [{
                    title: "Origen",
                    content: (
                        <Section>
                            <Section.Row variant="stat" title="Girador" value={check.counterparty_name ?? check.drawer_name ?? "—"} plain />
                            {check.sale_order && <Section.Row variant="stat" title="OV asociada" value={<DocumentRefLink documentRef={check.sale_order_document} />} plain />}
                            {check.notes && <Section.Row variant="stat" title="Notas" value={check.notes} plain />}
                        </Section>
                    ),
                }] : []}
            />
        </>
    )
}
