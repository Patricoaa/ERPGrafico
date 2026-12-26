"use client"

import type React from "react"
import { cn } from "@/lib/utils"

interface PrepressPanelProps {
  children: React.ReactNode
  className?: string
  id?: string
  /** `main` marks the page content landmark (one per page). Default `div`. */
  as?: "div" | "main"
}

/**
 * PrepressPanel — Dot‑grid canvas.
 *
 * Renders the dot‑grid background via the `.canvas‑prepress` CSS class.
 * Pass `className` for panel‑surface, rounded corners, shadows, etc.
 */
export function PrepressPanel({ children, className, id, as: Tag = "div" }: PrepressPanelProps) {
  return (
    <Tag id={id} className={cn("relative", className)}>
      {children}
    </Tag>
  )
}
