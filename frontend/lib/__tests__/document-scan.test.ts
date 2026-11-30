import { describe, it, expect } from "vitest"
import { SCANNABLE_DOCUMENTS, buildDocumentScanCode, parseDocumentScan, resolveDocumentCodeSymbology } from "../document-scan"

describe("parseDocumentScan", () => {
    it("reconoce una OV", () => {
        expect(parseDocumentScan("ERPOV42")).toEqual({ label: "sales.saleorder", id: 42 })
    })

    it("ignora espacios y mayúsculas/minúsculas", () => {
        expect(parseDocumentScan(" erpot1234 ")).toEqual({ label: "production.workorder", id: 1234 })
    })

    it.each(["ERPXX9", "ERPOV", "ERPOV0", "7801234567890", "OV-42", "ERPOV42X", "ABC123", ""])(
        "devuelve null para %j",
        (text) => {
            expect(parseDocumentScan(text)).toBeNull()
        },
    )
})

describe("buildDocumentScanCode", () => {
    it("arma el código de una OV", () => {
        expect(buildDocumentScanCode("sales.saleorder", 42)).toBe("ERPOV42")
    })

    it("devuelve null para un tipo no escaneable", () => {
        expect(buildDocumentScanCode("billing.invoice", 1)).toBeNull()
    })

    it("ida y vuelta para cada tipo registrado", () => {
        for (const label of Object.values(SCANNABLE_DOCUMENTS)) {
            const code = buildDocumentScanCode(label, 7)
            expect(code).not.toBeNull()
            expect(parseDocumentScan(code ?? "")).toEqual({ label, id: 7 })
        }
    })
})

describe("resolveDocumentCodeSymbology", () => {
    it("usa Code 128 por defecto (lectores 1D)", () => {
        expect(resolveDocumentCodeSymbology(undefined)).toBe("code128")
        expect(resolveDocumentCodeSymbology("")).toBe("code128")
        expect(resolveDocumentCodeSymbology("otro")).toBe("code128")
    })

    it("acepta qr para lectores 2D", () => {
        expect(resolveDocumentCodeSymbology("qr")).toBe("qr")
        expect(resolveDocumentCodeSymbology(" QR ")).toBe("qr")
    })
})
