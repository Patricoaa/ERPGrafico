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

export type NextcloudBrowseScope = 'root' | 'account'

export interface NextcloudTestResult {
    ok: boolean
    detail?: string
    entries?: number
}

/** Mi conexión con Nextcloud (ADR-0228). La contraseña de aplicación nunca llega al navegador. */
export interface NextcloudAccount {
    connected: boolean
    login_name: string
    connected_at: string | null
    last_used_at: string | null
}

export type NextcloudOpenReason = 'not_connected' | 'no_access' | 'revoked' | 'error'

export interface NextcloudOpenLinks {
    web_url: string
    /** `nc://…` listo para el cliente de sync; `null` si no se pudo armar (ver `reason`). */
    local_url: string | null
    reason: NextcloudOpenReason | null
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

    getAccount: async (): Promise<NextcloudAccount> => {
        const { data } = await api.get<NextcloudAccount>('/core/nextcloud-account/current/')
        return data
    },

    /** Inicia el Login Flow v2; la persona concede el acceso en `login_url`. */
    startConnect: async (): Promise<{ login_url: string }> => {
        const { data } = await api.post<{ login_url: string }>('/core/nextcloud-account/connect/')
        return data
    },

    pollConnect: async (): Promise<{ status: 'pending' | 'connected' }> => {
        const { data } = await api.post<{ status: 'pending' | 'connected' }>('/core/nextcloud-account/poll/')
        return data
    },

    disconnect: async (): Promise<void> => {
        await api.post('/core/nextcloud-account/disconnect/')
    },

    openLocal: async (fileId: number): Promise<NextcloudOpenLinks> => {
        const { data } = await api.post<NextcloudOpenLinks>('/core/nextcloud-account/open-local/', { file_id: fileId })
        return data
    },

    /** `scope: "account"` lista desde la raíz de la cuenta (para elegir la carpeta raíz); exige permiso de configuración. */
    browse: async (path: string, scope: NextcloudBrowseScope = 'root'): Promise<NextcloudListing> => {
        const params = scope === 'account' ? { path, scope } : { path }
        const { data } = await api.get<NextcloudListing>('/core/nextcloud-settings/browse/', { params })
        return data
    },
}

/** URL con que se abre un archivo de Nextcloud (ADR-0227 §6). Sin servidor configurado: `null`. */
export function nextcloudFileUrl(baseUrl: string | undefined, fileId: number): string | null {
    return baseUrl ? `${baseUrl.replace(/\/+$/, '')}/f/${fileId}` : null
}
