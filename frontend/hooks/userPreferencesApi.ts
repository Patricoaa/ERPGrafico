import api from '@/lib/api'

export async function getUserPreferences(): Promise<Record<string, unknown>> {
  const res = await api.get<Record<string, unknown>>('/core/preferences/')
  // eslint-disable-next-line pagination/no-raw-response-data
  return res.data
}

export async function saveUserPreference(key: string, value: unknown): Promise<void> {
  await api.patch('/core/preferences/', { [key]: value })
}
