
"use client"

import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from "lucide-react"
import { useTheme } from "next-themes"
import { Toaster as Sonner, type ToasterProps } from "sonner"

/** Distance kept free above the bottom edge so a toast does not hide footer actions. */
const FOOTER_CLEARANCE = "5rem"

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme()

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      position="bottom-right"
      // Stacked toasts hid the footer buttons of forms and drawers (P2-14): the stack stays collapsed
      // (only the newest is full size), holds at most 3 and lasts 4 s unless a toast sets its own time.
      expand={false}
      visibleToasts={3}
      duration={4000}
      // Free zone above the footer (P2-14): drawer, wizard and form footers are ~4 rem tall, so the stack
      // starts at 5 rem and never covers «Crear contacto» or the POS actions.
      offset={{ bottom: FOOTER_CLEARANCE, right: "1rem" }}
      mobileOffset={{ bottom: FOOTER_CLEARANCE, left: "0.75rem", right: "0.75rem" }}
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      {...props}
    />
  )
}

export { Toaster }
