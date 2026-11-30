'use client'

import { useMutation } from '@tanstack/react-query'
import { showApiError } from '@/lib/errors'
import { productionApi } from '../api/productionApi'

/** Abre el PDF de la OT (con su código de escaneo) en una pestaña nueva para imprimirlo desde el visor del navegador. */
export function usePrintWorkOrder(): { printWorkOrder(id: number): void; isPrinting: boolean } {
  const mutation = useMutation({
    mutationFn: (id: number) => productionApi.printWorkOrderPdf(id),
    // eslint-disable-next-line mutation/must-mark-local -- solo lee un PDF: no cambia datos, no hay eco realtime que suprimir
    onSuccess: (blob) => {
      const url = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }))
      window.open(url, '_blank')
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
    },
    onError: (err) => showApiError(err, 'Error al generar PDF'),
  })
  return { printWorkOrder: mutation.mutate, isPrinting: mutation.isPending }
}
