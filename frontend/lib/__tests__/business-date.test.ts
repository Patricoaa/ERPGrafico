import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { formatDate, formatRelativeDay, dueHint } from "@/components/entity-view/core/formatters"
import { formatDateWith, formatPlainDate, formatTimeWith, toDateOnlyISO } from "@/lib/utils"
import { businessDayOf, businessNow, businessToday, businessTodayDate, msUntilNextBusinessDay, syncServerClock } from "../business-date"

const NIGHT = "2027-01-01T02:30:00Z" // 31/12/2026 23:30 en Chile
const at = (now: string) => vi.useFakeTimers({ toFake: ["Date"], now: new Date(now) })

beforeEach(() => { at(NIGHT) })
afterEach(() => {
    syncServerClock(new Date().toISOString())
    vi.useRealTimers()
    process.env.TZ = "America/Santiago"
})

// El resultado no puede depender de la zona del equipo.
describe.each(["America/Santiago", "UTC", "Asia/Tokyo"])("equipo en %s", (tz) => {
    beforeEach(() => { process.env.TZ = tz })

    it("hoy es el día de Chile", () => {
        expect(businessToday()).toBe("2026-12-31")
        expect(toDateOnlyISO(businessTodayDate())).toBe("2026-12-31")
    })

    it.each([NIGHT, "2026-12-31T23:30:00-03:00", "2027-01-01T02:30:00+00:00"])("el instante %s se muestra igual", (value) => {
        expect(businessDayOf(value)).toBe("2026-12-31")
        expect(formatPlainDate(value)).toBe("31/12/2026")
        expect(formatTimeWith(value)).toBe("23:30")
        expect(formatDate(value, true)).toBe("31/12/2026 23:30")
        expect(formatDateWith(value, { day: "2-digit", month: "2-digit" })).toBe("31/12")
        expect(formatRelativeDay(value)).toBe("hoy")
    })

    it("una fecha civil no se mueve", () => {
        expect(businessDayOf("2026-12-31")).toBe("2026-12-31")
        expect(formatPlainDate("2026-12-31")).toBe("31/12/2026")
        expect(formatDateWith("2026-12-31", { day: "2-digit", month: "2-digit" })).toBe("31/12")
        expect(dueHint("2026-12-31", true)?.text).toBe("vence hoy")
        expect(dueHint("2027-01-01", true)?.text).toBe("vence en 1 d")
    })
})

it("en invierno Chile va cuatro horas atrás", () => {
    expect(businessDayOf("2026-07-01T03:30:00Z")).toBe("2026-06-30")
    expect(businessDayOf("2026-07-01T04:00:00Z")).toBe("2026-07-01")
})

it("sigue al reloj del servidor si el del equipo está mal", () => {
    syncServerClock("2026-11-13T20:35:00+00:00")
    expect(businessNow().toISOString()).toBe("2026-11-13T20:35:00.000Z")
    expect(businessToday()).toBe("2026-11-13")
})

it("no se ajusta por la latencia ni por una respuesta ilegible", () => {
    syncServerClock("2027-01-01T02:30:20Z")
    expect(businessNow().toISOString()).toBe("2027-01-01T02:30:00.000Z")
    syncServerClock("")
    expect(businessToday()).toBe("2026-12-31")
})

it("calcula cuánto falta para el día siguiente", () => {
    expect(msUntilNextBusinessDay()).toBe(30 * 60 * 1000)
})

it("un valor ilegible no rompe la pantalla", () => {
    expect(formatPlainDate("sin fecha")).toBe("-")
    expect(formatRelativeDay("sin fecha")).toBeNull()
    expect(dueHint("sin fecha", true)).toBeNull()
})
