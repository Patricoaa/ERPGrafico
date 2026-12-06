import { useQuery } from '@tanstack/react-query'
import { posApi } from '../api/posApi'
import { POS_SESSIONS_QUERY_KEY } from '@/hooks/usePOSSessions'

// Las consultas de sesiones de POS viven en `/hooks` (las usan ventas y tesorería sin importar `pos`);
// aquí se reexportan para el resto de la feature.
export * from '@/hooks/usePOSSessions'

/**
 * ADR-0128: motivos de diferencia disponibles y cuentas de traspaso para apertura y cierre.
 * Legible por cualquier usuario autenticado (el cajero no tiene permisos de contabilidad/tesorería).
 */
export function usePOSJustifyOptions(enabled = true) {
    return useQuery({
        queryKey: [...POS_SESSIONS_QUERY_KEY, 'justify-options'],
        queryFn: () => posApi.getJustifyOptions(),
        enabled,
        staleTime: 0,
    })
}
