import api from "@/lib/api"
import {
    documentRefSchema,
    documentRelationsSchema,
    type DocumentRef,
    type DocumentRelations,
    type DocumentRelationsFilters,
} from "../types"

export interface DocumentPdf {
    blob: Blob
    filename: string
}

/** Endpoints del modelo documental común (ADR-0080). */
export const documentsApi = {
    getRef: async (label: string, id: number): Promise<DocumentRef> => {
        const { data } = await api.get<unknown>(`/core/documents/${label}/${id}/`)
        return documentRefSchema.parse(data)
    },

    /** PDF del documento (ADR-0169 §7) con el nombre de archivo que propone el backend. */
    getPdf: async (label: string, id: number, params?: Record<string, string>): Promise<DocumentPdf> => {
        const response = await api.get<Blob>(`/core/documents/${label}/${id}/pdf/`, { responseType: "blob", params })
        const disposition = String(response.headers["content-disposition"] ?? "")
        const filename = /filename="([^"]+)"/.exec(disposition)?.[1] ?? `${label}-${id}.pdf`
        return { blob: new Blob([response.data], { type: "application/pdf" }), filename }
    },

    getRelations: async (label: string, id: number, filters?: DocumentRelationsFilters): Promise<DocumentRelations> => {
        const { data } = await api.get<unknown>(`/core/documents/${label}/${id}/relations/`, { params: filters })
        return documentRelationsSchema.parse(data)
    },
}
