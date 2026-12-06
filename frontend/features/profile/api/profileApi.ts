import api from "@/lib/api"
import type { MyProfile, ChangePasswordPayload } from "@/types/profile"

export { getUserPreferences, saveUserPreference } from '@/hooks/userPreferencesApi'

export async function getMyProfile(): Promise<MyProfile> {
  const res = await api.get<MyProfile>('/core/auth/my-profile/')
  return res.data
}

export async function updateThemePreference(theme: 'light' | 'dark' | 'system'): Promise<MyProfile['user']> {
  const res = await api.patch<MyProfile['user']>('/core/auth/me/', { theme })
  return res.data
}

export async function getEmployeePayrollPreview(payrollId: number | string): Promise<Record<string, unknown>> {
    const res = await api.get<Record<string, unknown>>(`/core/auth/my-profile/payrolls/${payrollId}/preview/`)
    return res.data
}

export async function changePassword(data: ChangePasswordPayload): Promise<{ detail: string }> {
  const res = await api.post<{ detail: string }>('/core/auth/change-password/', data)
  return res.data
}

export async function downloadPayrollPdf(payrollId: number, filename?: string): Promise<void> {
  // Salida documental única (ADR-0169); `download=1` → adjunto
  const res = await api.get<Blob>(`/core/documents/hr.payroll/${payrollId}/pdf/`, {
    responseType: 'blob',
    params: { download: '1' },
  })
  const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename || `Liquidacion_${payrollId}.pdf`
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.URL.revokeObjectURL(url)
}

export async function downloadMultiplePayrollPdfs(payrollIds: number[]): Promise<void> {
  // Download each PDF sequentially with a small delay to avoid overwhelming the server
  for (const id of payrollIds) {
    await downloadPayrollPdf(id)
    await new Promise(resolve => setTimeout(resolve, 300))
  }
}
