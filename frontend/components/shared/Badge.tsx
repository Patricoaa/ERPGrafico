"use client"

/**
 * Badge — Unified visual primitive for all badge-style elements.
 *
 * Architecture:
 *   Badge (this file)    ← single source of visual truth
 *     └── StatusBadge   ← thin wrapper: resolveStatus() → Badge
 *     └── Chip          ← thin wrapper: Badge with tracking="wide"
 *     └── EntityBadge   ← thin wrapper: resolveEntity() → Badge + optional Link
 *
 * Contract: docs/20-contracts/component-badge.md
 *
 * Typography invariants (never override in consumers):
 *   font-sans + font-medium + text-xs + borderless (CurrencyFlow aesthetic, ADR-0068)
 *   tracking controlled by `tracking` prop (see contract rationale)
 *
 * DO NOT import Badge directly in features or pages.
 * Use StatusBadge, Chip, or EntityBadge instead.
 */

import type React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'
import { type LucideIcon } from 'lucide-react'
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from '@/components/ui/tooltip'

// ─── CVA Definition ────────────────────────────────────────────────────────────

const badgeVariants = cva(
    // Base — invariant across all uses
    'inline-flex items-center justify-center font-sans font-medium leading-none shrink-0 transition-all duration-200',
    {
        variants: {
            /**
             * intent — semantic color. Maps to design token pairs (bg/text).
             * Never pass raw colors to Badge — use intent.
             */
            intent: {
                neutral:     'bg-muted/60 text-muted-foreground',
                info:        'bg-info/10 text-info-text',
                success:     'bg-success/10 text-success-text',
                warning:     'bg-warning/10 text-warning-text',
                destructive: 'bg-destructive/10 text-destructive-text',
                primary:     'bg-primary/10 text-primary',
                /* Layer 1 categorical intents (ADR-0064) — fixed process inks,
                   only for categorical chips (e.g. payment_method), never for state. */
                cyan:        'bg-cyan/10 text-cyan',
                magenta:     'bg-magenta/10 text-magenta',
                yellow:      'bg-yellow/10 text-yellow',
                black:       'bg-foreground/10 text-foreground', // K plate = foreground so it reads in dark mode (ADR-0157)
            },

            /**
             * size — controls height, padding, font-size and icon size.
             * xs/sm follow Chip scale. md/lg follow StatusBadge scale.
             */
            size: {
                xs: 'h-4.5 px-2 text-xs gap-1',
                sm: 'h-5.5 px-2.5 text-xs gap-1',
                md: 'px-2 py-0.5 text-xs gap-1',
                lg: 'h-8 px-4 text-sm gap-1.5',
                xl: 'h-10 px-6 text-base gap-2',
            },

            /**
             * tracking — letter spacing variant.
             * "normal" (no tracking) is the CurrencyFlow default.
             * "wide"  (tracking-widest) → Chip: short tags at 9-11px need max spacing.
             * "tight" (tracking-tight)  → Status/Entity: longer labels, prevents overflow.
             * This distinction is load-bearing — see component-badge.md §typography.
             */
            tracking: {
                normal: '',
                wide:  'tracking-widest',
                tight: 'tracking-tight',
            },

            /**
             * shape — square (default, rounded-sm CurrencyFlow) or pill.
             * hub and dot are separate render paths (see below).
             */
            shape: {
                pill:   'rounded-full',
                square: 'rounded-sm',
            },

            /**
             * appearance — solid (default) or ghost (transparent background).
             */
            appearance: {
                solid: '',
                ghost: 'bg-transparent',
            },
        },
        defaultVariants: {
            intent:   'neutral',
            size:     'md',
            tracking: 'normal',
            shape:    'square',
            appearance: 'solid',
        },
    }
)

// ─── Icon size map ─────────────────────────────────────────────────────────────

const ICON_SIZES: Record<string, string> = {
    xs: 'h-2.5 w-2.5',
    sm: 'h-3 w-3',
    md: 'h-3.5 w-3.5',
    lg: 'h-4 w-4',
    xl: 'h-5 w-5',
}

const DOT_SIZES: Record<string, string> = {
    xs: 'h-1.5 w-1.5',
    sm: 'h-1.5 w-1.5',
    md: 'h-2 w-2',
    lg: 'h-2 w-2',
    xl: 'h-2.5 w-2.5',
}

// ─── Props ─────────────────────────────────────────────────────────────────────

export interface BadgeProps extends VariantProps<typeof badgeVariants> {
    children?: React.ReactNode
    /** Leading icon — same color as text, size controlled by `size` */
    icon?: LucideIcon
    /** Optional leading dot (inherits text color) */
    dot?: boolean
    /** layout/position only — never override typography or colors */
    className?: string
}

// ─── Dot variant props ─────────────────────────────────────────────────────────

export interface BadgeDotProps
    extends Pick<BadgeProps, 'intent' | 'size' | 'className'> {
    children: React.ReactNode
}

// ─── Hub variant props ─────────────────────────────────────────────────────────

export interface BadgeHubProps
    extends Pick<BadgeProps, 'intent' | 'className'> {
    icon: LucideIcon
    /** Tooltip shown on hover */
    tooltip?: string
    size?: 'sm' | 'md'
    /** Progress percentage (0-100). When set, renders an SVG ring overlay */
    progress?: number
}

// ─── Main Badge component ──────────────────────────────────────────────────────

/**
 * Badge — pill visual primitive.
 * Use via StatusBadge, Chip, or EntityBadge — not directly in features.
 */
export function Badge({
    children,
    icon: Icon,
    dot,
    intent,
    size,
    tracking,
    shape,
    className,
}: BadgeProps) {
    const iconSize = ICON_SIZES[size ?? 'md']
    const dotSize = DOT_SIZES[size ?? 'md']

    return (
        <span className={cn(badgeVariants({ intent, size, tracking, shape }), className)}>
            {dot && (
                <span className={cn('inline-block rounded-full shrink-0 bg-current', dotSize)} />
            )}
            {Icon && (
                <Icon
                    className={cn(iconSize, 'shrink-0')}
                />
            )}
            {children}
        </span>
    )
}

/** Dot colour per intent, shared by Badge.Dot (live indicator) and Badge.Quiet (status in lists). */
const DOT_COLOR: Record<string, string> = {
    neutral:     'bg-muted-foreground',
    info:        'bg-info',
    success:     'bg-success',
    warning:     'bg-warning',
    destructive: 'bg-destructive',
    primary:     'bg-primary',
    cyan:        'bg-cyan',
    magenta:     'bg-magenta',
    yellow:      'bg-yellow',
    black:       'bg-foreground',
}

/**
 * Badge.Dot — animated dot + label. For live/real-time status indicators.
 *
 * @example
 * <Badge.Dot intent="success">En línea</Badge.Dot>
 */
Badge.Dot = function BadgeDot({ intent = 'neutral', size = 'md', children, className }: BadgeDotProps) {

    return (
        <div className={cn('inline-flex items-center gap-1.5', className)}>
            <div className={cn('h-2 w-2 rounded-full animate-pulse', DOT_COLOR[intent ?? 'neutral'])} />
            <span className={cn(
                'font-sans font-medium tracking-tight leading-none',
                size === 'xs' || size === 'sm' ? 'text-xs' : 'text-xs text-muted-foreground',
            )}>
                {children}
            </span>
        </div>
    )
}

/**
 * Badge.Hub — circular icon badge for workflow dashboards.
 * Shows a tooltip on hover.
 *
 * @example
 * <Badge.Hub intent="success" icon={CheckCircle} tooltip="Pagado" />
 */
Badge.Hub = function BadgeHub({ intent = 'neutral', icon: Icon, tooltip, size = 'sm', progress, className }: BadgeHubProps) {
    const colorMap: Record<string, string> = {
        neutral:     'text-muted-foreground bg-muted border-muted-foreground/20',
        info:        'text-info-text bg-info/10 border-info/20',
        success:     'text-success-text bg-success/10 border-success/20',
        warning:     'text-warning-text bg-warning/10 border-warning/20',
        destructive: 'text-destructive-text bg-destructive/10 border-destructive/20',
        primary:     'text-primary bg-primary/10 border-primary/20',
        cyan:        'text-cyan bg-cyan/10 border-cyan/20',
        magenta:     'text-magenta bg-magenta/10 border-magenta/20',
        yellow:      'text-yellow bg-yellow/10 border-yellow/20',
        black:       'text-foreground bg-foreground/10 border-foreground/20',
    }

    const ringColor: Record<string, string> = {
        neutral:     'text-muted-foreground',
        info:        'text-info-text',
        success:     'text-success-text',
        warning:     'text-warning-text',
        destructive: 'text-destructive-text',
        primary:     'text-primary',
        cyan:        'text-cyan',
        magenta:     'text-magenta',
        yellow:      'text-yellow',
        black:       'text-foreground',
    }

    const hasProgress = progress !== undefined
    const containerSize = size === 'sm' ? 24 : 32
    const strokeWidth = size === 'sm' ? 2.5 : 3
    const radius = (containerSize - strokeWidth) / 2
    const circumference = 2 * Math.PI * radius
    const clamped = Math.min(100, Math.max(0, progress ?? 0))
    const offset = circumference * (1 - clamped / 100)

    const bgStyles = hasProgress
        ? 'text-muted-foreground bg-muted border-muted-foreground/20'
        : colorMap[intent ?? 'neutral']

    const hubEl = (
        <div className={cn(
            'relative inline-flex items-center justify-center rounded-full border transition-all duration-200',
            bgStyles,
            size === 'sm' ? 'w-6 h-6' : 'w-8 h-8',
            className,
        )}>
            <Icon className={size === 'sm' ? 'h-3 w-3' : 'h-4 w-4'} />
            {hasProgress && (
                <svg
                    className="absolute inset-0 w-full h-full -rotate-90"
                    viewBox={`0 0 ${containerSize} ${containerSize}`}
                    aria-hidden="true"
                >
                    <circle
                        cx={containerSize / 2}
                        cy={containerSize / 2}
                        r={radius}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={strokeWidth}
                        strokeDasharray={circumference}
                        strokeDashoffset={offset}
                        strokeLinecap="round"
                        className={cn(
                            'transition-all duration-300',
                            ringColor[intent ?? 'neutral'],
                            clamped === 0 && 'opacity-0',
                        )}
                    />
                </svg>
            )}
        </div>
    )

    if (!tooltip) return hubEl

    return (
        <TooltipProvider delayDuration={0}>
            <Tooltip>
                <TooltipTrigger asChild>{hubEl}</TooltipTrigger>
                <TooltipContent
                    side="top"
                    className=" font-extrabold uppercase text-3xs tracking-tighter"
                >
                    {tooltip}
                </TooltipContent>
            </Tooltip>
        </TooltipProvider>
    )
}

// Export variants for consumers that need to extend (e.g. EntityBadge link styles)
export { badgeVariants }

/**
 * Badge.Quiet — static dot + text, no fill and no pulse. For states that need no attention in a list
 * (ADR-0207): the colour is carried by the dot, the text stays in the foreground tone.
 *
 * `xs`/`sm` drop the text to `text-2xs` so the state fits a dense strip (component-contracts.md › StatusBadge);
 * `md` keeps the default `text-xs`.
 *
 * @example
 * <Badge.Quiet intent="success">Confirmado</Badge.Quiet>
 * <Badge.Quiet intent="success" size="xs">Cerrado</Badge.Quiet>
 */
Badge.Quiet = function BadgeQuiet({ intent = 'neutral', size = 'md', children, className }: BadgeDotProps) {
    return (
        <span className={cn('inline-flex items-center gap-1.5', className)}>
            <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', DOT_COLOR[intent ?? 'neutral'])} />
            <span className={cn('font-sans text-xs font-medium leading-none text-foreground', (size === 'xs' || size === 'sm') && 'text-2xs')}>{children}</span>
        </span>
    )
}
