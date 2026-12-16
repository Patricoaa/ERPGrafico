import api from '@/lib/api'

/** Espejo de `NextcloudSettingsSerializer` (ADR-0227). La contraseña nunca llega: solo `has_app_password`. */
export interface NextcloudSettings {
    enabled: boolean
    base_url: string
    /** Dirección que abren las personas y su cliente; vacío = `base_url`. */
    public_url: string
    username: string
    has_app_password: boolean
    root_path: string
}

export interface NextcloudSettingsPayload extends Partial<Omit<NextcloudSettings, 'has_app_password'>> {
    /** Solo escritura. */
    app_password?: string
}

export interface NextcloudStatus {
    enabled: boolean
    base_url: string
}

export interface NextcloudEntry {
    name: string
    /** Relativa a la carpeta raíz configurada, con "/" inicial. */
    path: string
    is_dir: boolean
    file_id: number | null
    size: number | null
    modified: string | null
    mime_type: string | null
}

export interface NextcloudListing {
    path: string
    entries: NextcloudEntry[]
}

export interface NextcloudTestResult {
    ok: boolean
    detail?: string
    entries?: number
}

export const nextcloudApi = {
    getSettings: async (): Promise<NextcloudSettings> => {
        const { data } = await api.get<NextcloudSettings>('/core/nextcloud-settings/current/')
        return data
    },

    updateSettings: async (payload: NextcloudSettingsPayload): Promise<NextcloudSettings> => {
        const { data } = await api.patch<NextcloudSettings>('/core/nextcloud-settings/current/', payload)
        return data
    },

    test: async (): Promise<NextcloudTestResult> => {
        const { data } = await api.post<NextcloudTestResult>('/core/nextcloud-settings/test/')
        return data
    },

    getStatus: async (): Promise<NextcloudStatus> => {
        const { data } = await api.get<NextcloudStatus>('/core/nextcloud-settings/status/')
        return data
    },

    browse: async (path: string): Promise<NextcloudListing> => {
        const { data } = await api.get<NextcloudListing>('/core/nextcloud-settings/browse/', { params: { path } })
        return data
    },
}

/** URL con que se abre un archivo de Nextcloud (ADR-0227 §6). Sin servidor configurado: `null`. */
export function nextcloudFileUrl(baseUrl: string | undefined, fileId: number): string | null {
    return baseUrl ? `${baseUrl.replace(/\/+$/, '')}/f/${fileId}` : null
}
