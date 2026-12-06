import { useQuery } from '@tanstack/react-query'
import api from '@/lib/api'
import type { CompanyBranding } from '@/types/branding'
import { staleTime } from '@/lib/query-config'

export const COMPANY_BRANDING_QUERY_KEY = ['company-branding']

/** Public branding — no authentication required. */
export async function fetchCompanyBranding(): Promise<CompanyBranding> {
    const { data } = await api.get<CompanyBranding>('/core/company/branding/')
    return data
}

interface UseCompanyBrandingReturn {
    branding: CompanyBranding | undefined
    isLoading: boolean
}

/**
 * Public branding hook — does not require authentication.
 * Used by BrandingProvider for login, 404, sidebar, etc.
 */
export function useCompanyBranding(): UseCompanyBrandingReturn {
    const { data: branding, isLoading } = useQuery({
        queryKey: COMPANY_BRANDING_QUERY_KEY,
        queryFn: fetchCompanyBranding,
        staleTime: staleTime.slow, // 10 min — branding rarely changes
    })

    return { branding, isLoading }
}
