"use client"

import { useCallback } from "react"
import { useGlobalModals } from "@/components/providers/GlobalModalProvider"

/**
 * Lista de documentos ↔ pestañas de documento (ADR-0152, sustituye a ADR-0083/0101 §6).
 *
 * - `toggle(id, fila?)` abre el documento en **su propia pestaña** (`openEntity`): cada fila suma una pestaña y
 *   volver a elegir una ya abierta la activa. La fila sirve de `data` para el título (`OV-123`).
 * - El enlace profundo es `?open=label:id` y lo lee `GlobalModalProvider` (ADR-0168): la lista no lee la URL.
 * - `selectedId` es el documento de la pestaña activa de este `label` (resalta su fila); `isOpen` indica
 *   que esa pestaña está activa.
 * - `label = null` desactiva todo (listas incrustadas con su propia selección, p. ej. el POS).
 */
export function useDocumentSheetRoute(label: string | null) {
    const { openEntity, activeEntity } = useGlobalModals()

    const selectedId = label && activeEntity?.label === label ? activeEntity.id : null

    const toggle = useCallback((id: number, data?: unknown) => {
        if (label) openEntity(label, id, data)
    }, [label, openEntity])

    return { selectedId, isOpen: selectedId !== null, toggle }
}
