"use client"

import type React from "react"
import { getEntityMetadata, getEntityIcon, renderEntitySubtitle, renderEntitySubtitleSuffix, formatEntityDisplay } from "@/lib/entity-registry"
import type { DrawerMode } from '@/features/_shared'
import type { ReactNode } from "react"

export interface DrawerIdentityData {
  id?: number | string
  [key: string]: unknown
}

export type DrawerIdentityInput = unknown

export interface UseDrawerIdentityOptions {
  /** Sobrescribe el género detectado desde EntityMetadata */
  feminine?: boolean
  /** Subtítulo estático (string o JSX). Anula subtitleTemplate del registry. */
  overrideSubtitle?: ReactNode
  /** Texto adicional appended al subtitle tras " · ". Anula subtitleSuffixTemplate del registry. */
  subtitleSuffix?: string
  /** Título completamente custom (anula la resolución automática) */
  overrideTitle?: string
  /** Icono custom (anula el del registry) */
  icon?: React.ComponentType<{ className?: string }>
}

function feminineArticle(feminine: boolean): string {
  return feminine ? 'de la' : 'del'
}

function formatEntityTitle(label: string, mode: DrawerMode, data?: DrawerIdentityInput, feminine?: boolean) {
  const meta = getEntityMetadata(label)
  const entityTitle = meta?.title ?? label.split('.').pop() ?? label
  const record = data as Record<string, unknown> | null | undefined

  if (mode === 'create') {
    const prefix = feminine ? 'Nueva' : 'Nuevo'
    return `${prefix} ${entityTitle}`
  }

  if (mode === 'edit') {
    return `Editar ${entityTitle}`
  }

  if (meta?.shortTemplate && record) {
    const display = formatEntityDisplay(label, record)
    if (display) return display
  }

  const idStr = record?.id != null ? ` #${record.id}` : ''
  return `Ficha de ${entityTitle}${idStr}`
}

function formatDefaultSubtitle(mode: DrawerMode, label: string, feminine?: boolean) {
  const meta = getEntityMetadata(label)
  const entityTitle = meta?.title ?? label.split('.').pop() ?? label

  switch (mode) {
    case 'create':
      return `Ingrese los datos ${feminineArticle(feminine ?? false)} ${entityTitle.toLowerCase()}`
    case 'edit':
      return `Actualice la información ${feminineArticle(feminine ?? false)} ${entityTitle.toLowerCase()}`
    case 'view':
      // The title is the record's number: the subtitle names the kind of record (never filler like "Detalle de…").
      return entityTitle
  }
}

export function useDrawerIdentity(
  label: string,
  mode: DrawerMode,
  data?: DrawerIdentityInput,
  options?: UseDrawerIdentityOptions,
) {
  const meta = getEntityMetadata(label)

  const feminine = options?.feminine ?? meta?.feminine ?? false

  const title = options?.overrideTitle ?? formatEntityTitle(label, mode, data, feminine)

  const baseSubtitle = options?.overrideSubtitle ?? renderEntitySubtitle(label, data as Record<string, unknown> | null | undefined) ?? formatDefaultSubtitle(mode, label, feminine)
  const suffix = options?.subtitleSuffix ?? renderEntitySubtitleSuffix(label, data as Record<string, unknown> | null | undefined)
  const subtitleValue = suffix ? `${baseSubtitle} · ${suffix}` : baseSubtitle

  const IconComponent = options?.icon ?? getEntityIcon(label)

  return {
    title,
    subtitle: subtitleValue,
    icon: IconComponent,
  }
}
