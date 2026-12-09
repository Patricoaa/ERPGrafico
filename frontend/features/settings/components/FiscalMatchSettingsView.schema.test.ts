import { describe, expect, it } from "vitest"
import { fiscalMatchSettingsSchema, validateFiscalMatchSettings } from "./FiscalMatchSettingsView.schema"

const base = { fiscal_match_start_date: null, terminal_match_window_minutes: 15 }

describe("fiscalMatchSettingsSchema", () => {
    it("acota la ventana TUU entre 1 y 240 minutos", () => {
        for (const value of [0, 241]) {
            expect(fiscalMatchSettingsSchema.safeParse({ ...base, terminal_match_window_minutes: value }).success).toBe(false)
        }
        for (const value of [1, 240]) {
            expect(fiscalMatchSettingsSchema.safeParse({ ...base, terminal_match_window_minutes: value }).success).toBe(true)
        }
    })
    it("acepta la fecha de inicio vacía o ISO", () => {
        expect(validateFiscalMatchSettings(base)).toBe(true)
        expect(fiscalMatchSettingsSchema.safeParse({ ...base, fiscal_match_start_date: "2026-11-01" }).success).toBe(true)
        expect(fiscalMatchSettingsSchema.safeParse({ ...base, fiscal_match_start_date: "01/11/2026" }).success).toBe(false)
    })
})
