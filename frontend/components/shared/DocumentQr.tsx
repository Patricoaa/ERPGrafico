'use client'

import { QRCodeSVG } from 'qrcode.react'
import { buildDocumentScanCode } from '@/lib/document-scan'

interface DocumentQrProps {
  label: string
  id: number | null | undefined
  size?: number
  caption?: string
}

/**
 * QR interno de un documento para impresos (`ERP<código><id>`), leído por el lector USB del sistema.
 * Sin id o con un tipo no escaneable no dibuja nada. El QR usa negro sobre blanco por defecto (tinta de impresión).
 */
export function DocumentQr({ label, id, size = 96, caption }: DocumentQrProps) {
  const code = id == null ? null : buildDocumentScanCode(label, id)
  if (!code) return null
  return (
    <div className="flex flex-col items-center gap-1">
      <QRCodeSVG value={code} size={size} level="M" marginSize={2} />
      {caption && <p className="text-3xs">{caption}</p>}
      <p className="text-3xs font-mono">{code}</p>
    </div>
  )
}
