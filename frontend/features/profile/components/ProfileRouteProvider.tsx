"use client"

import type { ReactNode } from "react"
import { SkeletonShell, StaleDataBanner } from "@/components/shared"
import { Button } from "@/components/ui/button"
import { ProfileProvider } from "../context/ProfileProvider"
import { useProfile } from "../hooks/useProfile"

/**
 * Carga el perfil y monta `ProfileProvider` para las rutas `/profile/*` (P1-1): sus páginas leen el
 * perfil con `useMyProfile()`, que sin proveedor lanza un error técnico. El modal de perfil hace lo mismo.
 */
export function ProfileRouteProvider({ children }: { children: ReactNode }) {
    const { data: profile, isLoading, isError, refetch } = useProfile()

    return (
        <SkeletonShell isLoading={isLoading} ariaLabel="Cargando perfil">
            {!profile ? (
                <div className="flex flex-col items-center justify-center gap-4 py-16">
                    <p className="text-sm text-muted-foreground">No se pudo cargar el perfil. Intenta nuevamente.</p>
                    <Button type="button" variant="outline" onClick={() => refetch()}>
                        Reintentar
                    </Button>
                </div>
            ) : (
                <ProfileProvider profile={profile}>
                    {isError && <StaleDataBanner onRetry={() => refetch()} className="mb-4" />}
                    {children}
                </ProfileProvider>
            )}
        </SkeletonShell>
    )
}
