import { describe, expect, it } from "vitest"
import { missingForActivation, nextcloudSettingsSchema, type NextcloudSettingsFormValues } from "./NextcloudSettingsView.schema"

const base: NextcloudSettingsFormValues = {
    enabled: false,
    base_url: "http://nube.test:8080",
    public_url: "",
    username: "erp",
    root_path: "/Trabajos",
    app_password: "",
}

describe("nextcloudSettingsSchema", () => {
    it("acepta una configuración completa y una vacía", () => {
        expect(nextcloudSettingsSchema.safeParse(base).success).toBe(true)
        expect(nextcloudSettingsSchema.safeParse({ ...base, base_url: "", username: "", root_path: "" }).success).toBe(true)
    })

    it("exige http:// o https:// en la dirección", () => {
        expect(nextcloudSettingsSchema.safeParse({ ...base, base_url: "nube.test" }).success).toBe(false)
        expect(nextcloudSettingsSchema.safeParse({ ...base, base_url: "file:///etc" }).success).toBe(false)
    })

    it("valida la dirección para abrir enlaces solo si se indica", () => {
        expect(nextcloudSettingsSchema.safeParse({ ...base, public_url: "http://192.168.1.135:30027" }).success).toBe(true)
        expect(nextcloudSettingsSchema.safeParse({ ...base, public_url: "192.168.1.135" }).success).toBe(false)
    })

    it("rechaza «..» en la carpeta raíz", () => {
        expect(nextcloudSettingsSchema.safeParse({ ...base, root_path: "/a/../b" }).success).toBe(false)
    })
})

describe("missingForActivation", () => {
    it("no exige nada con la integración apagada", () => {
        expect(missingForActivation({ ...base, base_url: "" }, false)).toBeNull()
    })

    it("exige URL, usuario y contraseña (guardada o nueva) al activar", () => {
        expect(missingForActivation({ ...base, enabled: true }, false)).not.toBeNull()
        expect(missingForActivation({ ...base, enabled: true }, true)).toBeNull()
        expect(missingForActivation({ ...base, enabled: true, app_password: "x" }, false)).toBeNull()
        expect(missingForActivation({ ...base, enabled: true, username: "" }, true)).not.toBeNull()
    })
})
