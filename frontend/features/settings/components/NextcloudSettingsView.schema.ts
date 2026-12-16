import * as z from "zod"

/** Integraciones → Nextcloud (ADR-0227). Los límites siguen al modelo `NextcloudSettings`. */
export const nextcloudSettingsSchema = z
    .object({
        enabled: z.boolean(),
        base_url: z.string().trim().max(255, "Máximo 255 caracteres"),
        public_url: z.string().trim().max(255, "Máximo 255 caracteres"),
        username: z.string().trim().max(150, "Máximo 150 caracteres"),
        root_path: z
            .string()
            .trim()
            .max(500, "Máximo 500 caracteres")
            .refine((value) => !value.split(/[\\/]/).includes(".."), "No puede contener «..»"),
        /** Solo escritura: vacío conserva la guardada. */
        app_password: z.string(),
    })
    .refine((v) => v.base_url === "" || /^https?:\/\/\S+$/i.test(v.base_url), {
        message: "Debe empezar con http:// o https://",
        path: ["base_url"],
    })
    .refine((v) => v.public_url === "" || /^https?:\/\/\S+$/i.test(v.public_url), {
        message: "Debe empezar con http:// o https://",
        path: ["public_url"],
    })

export type NextcloudSettingsFormValues = z.infer<typeof nextcloudSettingsSchema>

/** Para activar la integración hacen falta URL, usuario y contraseña (guardada o nueva). */
export function missingForActivation(values: NextcloudSettingsFormValues, hasPassword: boolean): string | null {
    if (!values.enabled) return null
    if (!values.base_url || !values.username || (!values.app_password && !hasPassword)) {
        return "Para activar indica la URL, el usuario y la contraseña de aplicación."
    }
    return null
}
