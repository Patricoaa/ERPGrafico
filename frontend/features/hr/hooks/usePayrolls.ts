import { useQuery } from '@tanstack/react-query'
import { getPayrolls, getPayroll, getPayrollConcepts, getPayrollPayments } from '../api/hrApi'
import { getEmployeePayrollPreview } from '../api/hrApi'
import type {Payroll, PayrollConcept, PayrollPayment} from '@/types/hr'
import type { FilterState } from '@/components/shared'
import { staleTime } from '@/lib/query-config'

export const PAYROLLS_QUERY_KEY = ['hr', 'payrolls'] as const

export function usePayrolls(filters?: FilterState, { enabled = true }: { enabled?: boolean } = {}) {
    const query = useQuery({
        queryKey: [...PAYROLLS_QUERY_KEY, filters],
        queryFn: (): Promise<Payroll[]> => {
            const params: Record<string, string> = {}
            if (filters?.search) params.search = filters.search
            if (filters?.status) params.status = filters.status
            if (filters?.period_year) params.period_year = filters.period_year
            if (filters?.date_from) params.date_from = filters.date_from
            if (filters?.date_to) params.date_to = filters.date_to
            return getPayrolls(Object.keys(params).length ? params : undefined)
        },
        enabled,
        staleTime: staleTime.standard,
        placeholderData: (prev) => prev,
    })

    const payrolls = query.data ?? []
    const showSkeleton = query.isLoading && !payrolls.length
    const refetch = query.refetch
    const isRefetching = query.isFetching && !showSkeleton

    return {
        payrolls,
        isLoading: showSkeleton,
        refetch,
        isRefetching,
        isError: query.isError,
        error: query.error,
    }
}

export type EmployeeBasic = {
    id: number
    contact_detail?: { name?: string; tax_id?: string }
    position?: string
    department?: string
}

export function usePayrollDetail(payrollId: number, viewMode: 'admin' | 'employee' = 'admin', employee?: EmployeeBasic | null) {
    const { data: payrollDetail, isLoading, isError, refetch } = useQuery({
        queryKey: [...PAYROLLS_QUERY_KEY, 'detail', payrollId, viewMode],
        staleTime: staleTime.standard,
        queryFn: async () => {
            if (viewMode === 'employee') {
                const pData = await getEmployeePayrollPreview(payrollId) as Record<string, unknown>
                if (employee && pData) {
                    pData.employee_detail = (pData.employee_detail as Record<string, unknown>) || {
                        contact_detail: employee.contact_detail,
                        position: employee.position,
                        department: employee.department
                    }
                }
                return { payroll: pData as unknown as Payroll, concepts: [] as PayrollConcept[], payments: (pData.payments || []) as PayrollPayment[] }
            } else {
                const [pData, cData, pmtData] = await Promise.all([
                    getPayroll(payrollId),
                    getPayrollConcepts(),
                    getPayrollPayments({ payroll: String(payrollId) })
                ])
                return { payroll: pData, concepts: cData, payments: pmtData }
            }
        },
        enabled: !!payrollId,
    })
    return { payrollDetail: payrollDetail ?? null, isLoading, isError, refetch }
}
