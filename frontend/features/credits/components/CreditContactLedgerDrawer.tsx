"use client"

import { useMemo, useState } from "react"
import { Gavel, ShieldAlert, DollarSign, UserCheck } from "lucide-react"
import { toast } from "sonner"
import { DataCell, ActionConfirmModal, MoneyDisplay, type DocumentActionItem } from "@/components/shared"
import { EntityDrawer } from "@/features/_shared"
import { Collection, useEntityCollection } from "@/components/entity-view"
import { Input } from "@/components/ui/input"
import { formatEntityDisplay } from "@/lib/entity-registry"
import { formatMoney } from "@/lib/money"
import {
    writeOffSaleOrder,
    unblockContact,
    recoverDebt,
    type CreditContact,
    type CreditLedgerEntry,
} from "../api/creditsApi"
import { useCreditLedger } from "../hooks/useCreditLedger"
import { creditLedgerEntryEntity, creditLedgerEntryViews } from "../entity-view/creditLedgerEntry.entity"

export interface CreditContactLedgerDrawerProps {
    contact: CreditContact | null
    open: boolean
    onOpenChange: (open: boolean) => void
    mode: "portfolio" | "blacklist"
    onRefresh: () => void
}

export function CreditContactLedgerDrawer({
    contact,
    open,
    onOpenChange,
    mode,
    onRefresh,
}: CreditContactLedgerDrawerProps) {
    const [loadError, setLoadError] = useState<unknown>(null)
    const { ledger, isLoading, refetch } = useCreditLedger(contact?.id ?? 0, {
        includeAll: mode === "blacklist",
        onError: setLoadError,
    })

    const [writingOffDocId, setWritingOffDocId] = useState<number | null>(null)
    const [writeOffDoc, setWriteOffDoc] = useState<{ id: number; number: string; balance: number } | null>(null)
    const [unblocking, setUnblocking] = useState(false)
    const [recoveryAmount, setRecoveryAmount] = useState("")
    const [showRecoveryDialog, setShowRecoveryDialog] = useState(false)

    const handleWriteOffDoc = async (saleOrderId: number) => {
        setWritingOffDocId(saleOrderId)
        try {
            const res = await writeOffSaleOrder(saleOrderId)
            toast.success(`Documento castigado: ${res.journal_entry} por ${formatMoney(res.amount)}`)
            refetch()
            onRefresh()
        } catch (error) {
            const e = error as { response?: { data?: { error?: string } }; message?: string }
            toast.error(e.response?.data?.error || e.message || "Error al castigar documento")
        } finally {
            setWritingOffDocId(null)
            setWriteOffDoc(null)
        }
    }

    const handleUnblock = async () => {
        if (!contact) return
        setUnblocking(true)
        try {
            await unblockContact(contact.id)
            toast.success("Cliente desbloqueado correctamente.")
            onRefresh()
            onOpenChange(false)
        } catch (error) {
            const e = error as { response?: { data?: { error?: string } } }
            toast.error(e.response?.data?.error || "Error al desbloquear cliente.")
        } finally {
            setUnblocking(false)
        }
    }

    const handleRecover = async () => {
        if (!contact || !recoveryAmount) return
        try {
            await recoverDebt(contact.id, recoveryAmount)
            toast.success(`Recuperación de ${formatMoney(recoveryAmount)} registrada correctamente.`)
            setShowRecoveryDialog(false)
            setRecoveryAmount("")
            refetch()
            onRefresh()
        } catch (error) {
            const e = error as { response?: { data?: { error?: string } } }
            toast.error(e.response?.data?.error || "Error al registrar recuperación.")
        }
    }

    const isDefault = contact?.is_default_customer ?? false
    const drawerColumns = creditLedgerEntryViews.table.without(mode === "portfolio" ? "origin" : "status")

    const rowActions = mode === "portfolio"
        ? (entry: CreditLedgerEntry) => {
            if (writingOffDocId === entry.id) return null
            if (!isDefault || Number(entry.balance) <= 0) return null
            return (
                <DataCell.Action
                    icon={Gavel}
                    title="Castigar Documento"
                    className="text-destructive"
                    onClick={() => setWriteOffDoc({ id: entry.id, number: entry.number, balance: Number(entry.balance) })}
                />
            )
        }
        : undefined

    const collection = useEntityCollection(
        creditLedgerEntryEntity,
        { rows: isLoading ? [] : ledger },
        { pagination: { mode: "none" } },
    )

    const actions: DocumentActionItem[] = mode === "blacklist" ? [
        { id: "recover", label: "Registrar Pago", icon: DollarSign, onClick: () => setShowRecoveryDialog(true) },
        { id: "unblock", label: "Rehabilitar Crédito", icon: UserCheck, onClick: handleUnblock, disabled: unblocking },
    ] : []

    const record = useMemo(() => (contact ? { id: contact.id } : null), [contact])
    const identityOptions = useMemo(() => ({
        overrideTitle: contact?.name ?? "",
        overrideSubtitle: mode === "blacklist" ? "Historial de castigos e incobrables" : "Libro de créditos del cliente",
    }), [contact?.name, mode])

    return (
        <>
            <EntityDrawer
                archetype="ledger"
                label="contacts.contact"
                record={record}
                identityOptions={identityOptions}
                open={open}
                onOpenChange={onOpenChange}
                actions={actions}
                isLoading={isLoading}
                error={loadError}
            >
                <Collection.Root collection={collection} actions={rowActions ? (entry) => rowActions(entry) : undefined}>
                    <Collection.View
                        table={drawerColumns}
                        emptyTitle="Sin documentos"
                        emptyDescription={
                            mode === "blacklist"
                                ? "Sin registros de deudas castigadas."
                                : "Este cliente no tiene documentos pendientes."
                        }
                    />
                </Collection.Root>
            </EntityDrawer>

            <ActionConfirmModal
                open={!!writeOffDoc}
                onOpenChange={(o) => !o && setWriteOffDoc(null)}
                onConfirm={() => writeOffDoc ? handleWriteOffDoc(writeOffDoc.id) : undefined}
                title={`¿Castigar Documento ${formatEntityDisplay("sales.saleorder", { number: writeOffDoc?.number })}?`}
                description={
                    <div className="space-y-3 pt-1 text-sm leading-relaxed">
                        <p>Se castigará el saldo pendiente de <strong><MoneyDisplay amount={writeOffDoc?.balance} inline weight="bold" /></strong> para este documento.</p>
                    </div>
                }
                variant="destructive"
                icon={ShieldAlert}
                confirmText="Confirmar Castigo"
            />

            <ActionConfirmModal
                open={showRecoveryDialog}
                onOpenChange={setShowRecoveryDialog}
                onConfirm={handleRecover}
                title="Recuperación de Deuda"
                description={
                    <div className="space-y-4">
                        <p>Ingrese el monto recaudado para este cliente incobrable.</p>
                        <div className="py-2">
                            <Input
                                type="number"
                                placeholder="Ingrese monto..."
                                value={recoveryAmount}
                                onChange={(e) => setRecoveryAmount(e.target.value)}
                                className="font-mono text-lg text-foreground bg-background"
                            />
                        </div>
                    </div>
                }
                variant="default"
                confirmText="Registrar Pago"
            />
        </>
    )
}
