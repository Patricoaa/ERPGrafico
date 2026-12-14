import JsBarcode from "jsbarcode"
import { toast } from "sonner"

/** Descarga el código como PNG, siempre negro sobre blanco para que el lector lo lea impreso. */
export function downloadBarcodePng(value: string): void {
    const canvas = document.createElement("canvas")
    try {
        JsBarcode(canvas, value, {
            format: "CODE128",
            width: 2,
            height: 100,
            fontSize: 16,
            margin: 20,
            background: "white",
            lineColor: "black",
        })
    } catch (error) {
        console.error("Barcode generation failed:", error)
        toast.error(`No se puede dibujar el código «${value}»`)
        return
    }
    const link = document.createElement("a")
    link.download = `barcode-${value}.png`
    link.href = canvas.toDataURL("image/png")
    link.click()
    toast.success("Código de barras descargado")
}
