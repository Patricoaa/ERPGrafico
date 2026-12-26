"use client"

import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"

/** Settings screens made of «label — control» rows; the rest (users, audit, jobs, debug) are tables. */
const FORM_SECTIONS = new Set(["company", "accounts", "workflow", "integrations"])

/**
 * Caps the width of the form-like settings at about 900 px: on a wide screen the label sat on the left
 * and its control more than 1,000 px away (P2-13). Tables keep the full width.
 */
export function SettingsContentWidth({ children }: { children: React.ReactNode }) {
    const section = usePathname().split("/").filter(Boolean)[1]
    const capped = section !== undefined && FORM_SECTIONS.has(section)
    return (
        <div className={cn("flex-1 min-h-0 flex flex-col", capped && "w-full max-w-4xl")}>
            {children}
        </div>
    )
}
