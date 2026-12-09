"use client"

import { useState } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Banner, Section } from "@/components/shared"
import { Collection, useEntityCollection } from "@/components/entity-view"
import { Can } from "@/components/auth"
import { useAuth } from "@/contexts/AuthContext"
import { terminalProviderApiKeyEntity, terminalProviderApiKeyViews, useTerminalProviders } from "@/features/treasury"
import type { PaymentTerminalProvider } from "@/features/treasury"

import { TuuApiKeyModal } from "./TuuApiKeyModal"
import { tuuAssignableProviders, tuuListedProviders, tuuSetupState } from "./tuuProviders"

const CHANGE_PERMISSION = "treasury.change_paymentterminalprovider"

/** Aviso de configuración y API keys por proveedor TUU (ADR-0198). */
export function TuuApiKeysSection({ onNavigate }: { onNavigate?: () => void }) {
    const { providers, isLoading, error, refetch } = useTerminalProviders()
    const { can } = useAuth()
    const canChange = can(CHANGE_PERMISSION)
    /** `undefined` cerrado; `null` asociar eligiendo proveedor. */
    const [target, setTarget] = useState<PaymentTerminalProvider | null | undefined>(undefined)

    const listed = tuuListedProviders(providers)
    const assignable = tuuAssignableProviders(providers)
    const collection = useEntityCollection(
        terminalProviderApiKeyEntity,
        { rows: listed, rowCount: listed.length, isLoading, isRefetching: false, error: false, refetch },
        { pagination: { mode: "none" } },
    )

    if (error && providers.length === 0) {
        return (
            <Banner
                tone="destructive"
                title="No se pudieron cargar los proveedores de terminal"
                actions={<Button type="button" variant="outline" onClick={() => void refetch()}>Reintentar</Button>}
            />
        )
    }

    const setup = isLoading ? null : tuuSetupState(providers)

    return (
        <section className="space-y-4">
            {setup === "no-providers" && (
                <Banner
                    tone="warning"
                    title="No hay proveedores de terminal de cobro."
                    actions={(
                        <Button asChild variant="outline">
                            <Link href="/treasury/terminal-cobro/providers" onClick={onNavigate}>Ir a Proveedores</Link>
                        </Button>
                    )}
                >
                    Cree uno para poder asociarle la API key de TUU.
                </Banner>
            )}
            {setup === "no-key" && (
                <Banner tone="warning" title="Ningún proveedor tiene API key de TUU.">
                    Sin ella no se sincronizan ventas.
                </Banner>
            )}
            <Section.Header
                title="API keys"
                description="Una API key por cuenta TUU; sirve para todos sus terminales."
                actions={(
                    <Can permission={CHANGE_PERMISSION}>
                        <Button type="button" onClick={() => setTarget(null)} disabled={assignable.length === 0}>
                            Asociar API key
                        </Button>
                    </Can>
                )}
            />
            <Collection.Root
                collection={collection}
                label="API keys de TUU"
                onOpen={canChange ? (row) => setTarget(row) : undefined}
            >
                <Collection.View
                    table={terminalProviderApiKeyViews.table}
                    emptyTitle="Sin API keys"
                    emptyDescription="Asocie la API key de TUU a un proveedor de terminal de cobro."
                />
            </Collection.Root>
            {target !== undefined && (
                <TuuApiKeyModal
                    key={target?.id ?? "new"}
                    provider={target}
                    assignable={assignable}
                    open
                    onOpenChange={(open) => { if (!open) setTarget(undefined) }}
                />
            )}
        </section>
    )
}
