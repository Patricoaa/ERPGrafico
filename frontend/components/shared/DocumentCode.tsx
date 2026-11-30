'use client'

import { useEffect, useRef } from 'react'
import JsBarcode from 'jsbarcode'
import { QRCodeSVG } from 'qrcode.react'
import { DOCUMENT_CODE_SYMBOLOGY, buildDocumentScanCode, type DocumentCodeSymbology } from '@/lib/document-scan'

interface DocumentCodeProps {
  label: string
  id: number | null | undefined
  /** Por defecto la del sistema (`DOCUMENT_CODE_SYMBOLOGY`, Code 128). */
  symbology?: DocumentCodeSymbology
  caption?: string
}

/** Code 128 en negro sobre blanco (tinta de impresión), sin texto legible. */
function Code128({ value }: { value: string }) {
  const ref = useRef<SVGSVGElement | null>(null)
  useEffect(() => {
    if (!ref.current) return
    JsBarcode(ref.current, value, {
      format: 'CODE128',
      width: 2,
      height: 48,
      margin: 8,
      displayValue: false,
      background: '#ffffff',
      lineColor: '#000000',
    })
  }, [value])
  return <svg ref={ref} data-symbology="code128" className="h-12 w-auto max-w-full" />
}

/**
 * Código interno de un documento para impresos (`ERP<código><id>`), leído por el lector USB del sistema
 * (ADR-0166 / ADR-0167). No imprime el código en texto: lleva el pk (`ERPOV20` para OV-17) y confundiría con el
 * número del documento, que el impreso ya muestra. Sin id o con un tipo no escaneable no dibuja nada.
 */
export function DocumentCode({ label, id, symbology = DOCUMENT_CODE_SYMBOLOGY, caption }: DocumentCodeProps) {
  const code = id == null ? null : buildDocumentScanCode(label, id)
  if (!code) return null
  return (
    <div className="flex flex-col items-center gap-1">
      {symbology === 'qr'
        ? <QRCodeSVG value={code} size={96} level="M" marginSize={2} data-symbology="qr" />
        : <Code128 value={code} />}
      {caption && <p className="text-3xs">{caption}</p>}
    </div>
  )
}
