import { queryOptions } from "@tanstack/react-query"
import { queryClient } from "@/lib/react-query"
import { getUserPreferences } from "./userPreferencesApi"

/** Cuánto puede retrasar esta preferencia a la sesión. Pasado el tope se entra con la vista por defecto. */
const MAX_WAIT_MS = 1000

export const viewModePreferenceOptions = queryOptions({
    queryKey: ["user-preferences", "view_mode"],
    queryFn: async () => {
        const prefs = await getUserPreferences()
        return (prefs.view_mode ?? {}) as Record<string, string>
    },
    staleTime: 5 * 60 * 1000,
    // Decide la silueta de las colecciones: si se descartara de la caché, volverían a saltar de vista.
    gcTime: Infinity,
})

/**
 * Pide la vista preferida junto con la sesión, para que una colección la conozca antes de dibujarse
 * (ADR-0247). Nunca falla: un error o una respuesta lenta dejan la vista por defecto.
 */
export async function preloadViewModePreference(): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined
    await Promise.race([
        queryClient.prefetchQuery({ ...viewModePreferenceOptions, staleTime: 0, retry: false }),
        new Promise<void>((resolve) => { timer = setTimeout(resolve, MAX_WAIT_MS) }),
    ])
    clearTimeout(timer)
}

/** Al cerrar sesión: la preferencia es de la persona, no del equipo. */
export function clearViewModePreference(): void {
    queryClient.removeQueries({ queryKey: viewModePreferenceOptions.queryKey })
}
