"use client"

import type React from "react";
import { useState, useRef, useCallback, type KeyboardEvent } from "react"
import { X, Loader2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { Badge } from './Badge'
import { IconButton } from './ActionButtons'
import { Button } from "@/components/ui/button"
import { fadeInClass } from "./fade-in-class"

interface MultiTagInputProps {
    label?: string
    placeholder?: string
    values: string[]
    onAdd: (value: string) => void
    onRemove: (value: string) => void
    error?: string
    required?: boolean
    containerClassName?: string
    disabled?: boolean
    hint?: React.ReactNode
    suffix?: React.ReactNode
    suggestions?: string[]
    isLoadingSuggestions?: boolean
}

/**
 * MultiTagInput — A "combobox-style" multi-select tag input.
 * Integrates with the notched fieldset aesthetic.
 * Optionally renders a suggestion dropdown when `suggestions` is provided.
 */
export function MultiTagInput({
    label,
    placeholder,
    values,
    onAdd,
    onRemove,
    error,
    required,
    containerClassName,
    disabled = false,
    hint,
    suffix,
    suggestions,
    isLoadingSuggestions,
}: MultiTagInputProps) {
    const [inputValue, setInputValue] = useState("")
    const [isFocused, setIsFocused] = useState(false)
    const inputRef = useRef<HTMLInputElement>(null)
    const hasError = !!error

    const filteredSuggestions = suggestions
        ? suggestions.filter(
            (s) =>
                !values.includes(s) &&
                s.toLowerCase().includes(inputValue.toLowerCase())
        )
        : []

    const showSuggestions = isFocused && inputValue.length >= 2 && filteredSuggestions.length > 0

    const handleSelectSuggestion = useCallback((suggestion: string) => {
        onAdd(suggestion)
        setInputValue("")
        inputRef.current?.focus()
    }, [onAdd])

    const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key === "Enter") {
            e.preventDefault()
            const value = inputValue.trim()
            if (value && !values.includes(value)) {
                onAdd(value)
                setInputValue("")
            }
        } else if (e.key === "Backspace" && !inputValue && values.length > 0) {
            onRemove(values[values.length - 1])
        }
    }

    const handleContainerClick = () => {
        inputRef.current?.focus()
    }

    return (
        <div className={cn("space-y-1 relative w-full group", containerClassName)}>
            <fieldset
                onClick={handleContainerClick}
                className={cn(
                    "notched-field transition-all duration-200 cursor-text min-h-[44px] pb-1.5 pt-1",
                    "group-focus-within:border-primary group-focus-within:ring-1 group-focus-within:ring-primary/20",
                    hasError && "border-destructive group-focus-within:border-destructive group-focus-within:ring-destructive/20"
                )}
                data-error={hasError || undefined}
                data-disabled={disabled || undefined}
            >
                {label && (
                    <legend className={cn(
                        "px-1.5 text-3xs font-bold uppercase tracking-loose transition-colors duration-200",
                        hasError ? "text-destructive" : "text-muted-foreground group-focus-within:text-primary",
                    )}>
                        {label}
                        {required && (
                            <span className="text-destructive ml-0.5" aria-hidden="true">
                                *
                            </span>
                        )}
                    </legend>
                )}

                <div className="flex items-center w-full px-1">
                    <div className="flex flex-wrap items-center gap-1.5 px-2 flex-1">
                        {values.map((tag, index) => (
                            <Badge
                                key={`${tag}-${index}`}
                                intent="neutral"
                                size="sm"
                                className={cn("flex items-center gap-1", fadeInClass({ zoom: true, fade: false, duration: 200 }))}
                            >
                                {tag}
                                <IconButton
                                    type="button"
                                    variant="ghost"
                                    className="h-4 w-4 p-0 hover:bg-transparent hover:text-destructive"
                                    onClick={(e) => {
                                        e.stopPropagation()
                                        onRemove(tag)
                                    }}
                                >
                                    <X className="h-3 w-3" />
                                </IconButton>
                            </Badge>
                        ))}
                        <input
                            ref={inputRef}
                            type="text"
                            value={inputValue}
                            onChange={(e) => setInputValue(e.target.value)}
                            onKeyDown={handleKeyDown}
                            onFocus={() => setIsFocused(true)}
                            onBlur={() => setTimeout(() => setIsFocused(false), 150)}
                            placeholder={values.length === 0 ? placeholder : ""}
                            disabled={disabled}
                            className={cn(
                                "flex-1 min-w-[80px] bg-transparent border-none outline-none text-sm h-control-xs",
                                "placeholder:text-muted-foreground/50"
                            )}
                        />
                    </div>

                    {suffix && (
                        <div className="flex items-center justify-center pr-2 pl-1 text-muted-foreground/60 group-focus-within:text-primary transition-colors shrink-0 select-none">
                            {suffix}
                        </div>
                    )}
                </div>
            </fieldset>

            {showSuggestions && (
                <div className="absolute z-50 w-full mt-1 bg-popover border border-border rounded-md shadow-md max-h-[150px] overflow-y-auto">
                    {filteredSuggestions.map((suggestion) => (
                        <Button
                            key={suggestion}
                            type="button"
                            variant="ghost"
                            className="h-auto w-full justify-start rounded-md px-3 py-1.5 text-sm font-normal hover:bg-accent hover:text-accent-foreground"
                            onMouseDown={(e) => {
                                e.preventDefault()
                                handleSelectSuggestion(suggestion)
                            }}
                        >
                            {suggestion}
                        </Button>
                    ))}
                </div>
            )}

            {!showSuggestions && isLoadingSuggestions && inputValue.length >= 2 && (
                <div className="absolute z-50 w-full mt-1 bg-popover border border-border rounded-md shadow-md px-3 py-2">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
                </div>
            )}

            {hasError && (
                <p role="alert" className={cn("text-3xs font-medium text-destructive pl-1", fadeInClass({ from: "top", distance: 1, duration: 200 }))}>
                    {error}
                </p>
            )}

            {hint && !hasError && (
                <p className="text-3xs text-muted-foreground pl-1">
                    {hint}
                </p>
            )}
        </div>
    )
}
