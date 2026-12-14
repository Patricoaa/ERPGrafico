"use client"

import React, { useState, useEffect, useRef, useCallback } from "react"
import JsBarcode from "jsbarcode"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

import { BaseModal, FormFooter, LabeledContainer, FormStack } from '@/components/shared'
import { Barcode, Download, RefreshCw, Check } from "lucide-react"
import { toast } from "sonner"
import { downloadBarcodePng } from "./barcodeImage"

interface BarcodeModalProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    initialValue?: string
    onApply: (value: string) => void
}

export function BarcodeModal({ open, onOpenChange, initialValue = "", onApply }: BarcodeModalProps) {
    const [barcodeValue, setBarcodeValue] = useState(initialValue)
    const [mounted, setMounted] = useState(false)
    const barcodeSvgRef = useRef<SVGSVGElement | null>(null)

    const generateBarcode = useCallback((node: SVGSVGElement | null, value: string) => {
        if (!node || !value || !open) return
        
        try {
            JsBarcode(node, value, {
                format: "CODE128",
                width: 2,
                height: 100,
                displayValue: true,
                fontSize: 16,
                margin: 10,
                background: "transparent",
                lineColor: "currentColor",
            })
        } catch (error) {
            console.error("Barcode generation failed:", error)
        }
    }, [open])

    // Synchronize state with initialValue when opening
    useEffect(() => {
        if (open) {
            requestAnimationFrame(() => {
                setBarcodeValue(initialValue || "")
                // Reset mount flag to force re-render/re-generation
                setMounted(false)
            })
            
            // Short delay to allow Dialog to start opening
            const timer = setTimeout(() => {
                requestAnimationFrame(() => setMounted(true))
            }, 50)
            return () => clearTimeout(timer)
        } else {
            requestAnimationFrame(() => setMounted(false))
        }
    }, [open, initialValue])

    // Main generation effect
    useEffect(() => {
        if (open && mounted && barcodeSvgRef.current && barcodeValue) {
            // Use rAF to ensure the SVG is actually in the layout
            const rafId = requestAnimationFrame(() => {
                generateBarcode(barcodeSvgRef.current, barcodeValue)
            })
            return () => cancelAnimationFrame(rafId)
        }
    }, [barcodeValue, open, mounted, generateBarcode])

    const setRef = (node: SVGSVGElement | null) => {
        barcodeSvgRef.current = node
        if (node && barcodeValue) {
            generateBarcode(node, barcodeValue)
        }
    }

    const generateRandomBarcode = () => {
        // Generate a 12-digit random number (for EAN-13, we or simple numeric)
        const randomStr = Math.floor(Math.random() * 900000000000 + 100000000000).toString()
        setBarcodeValue(randomStr)
    }

    return (
        <BaseModal
            open={open}
            onOpenChange={onOpenChange}
            size="md"
            icon={Barcode}
            title="Código de Barras"
            description="Visualice, genere o descargue el código de barras para este producto."
            footer={
                <FormFooter
                    leftActions={
                        <Button
                            type="button"
                            variant="secondary"
                            className="gap-2"
                            onClick={() => downloadBarcodePng(barcodeValue)}
                            disabled={!barcodeValue}
                        >
                            <Download className="h-4 w-4" />
                            Descargar
                        </Button>
                    }
                    actions={
                        <>
                            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                                Cancelar
                            </Button>
                            <Button 
                                type="button" 
                                variant="default" 
                                className="gap-2"
                                onClick={() => {
                                    onApply(barcodeValue)
                                    onOpenChange(false)
                                    toast.success("Código de barras aplicado")
                                }}
                                disabled={!barcodeValue}
                            >
                                <Check className="h-4 w-4" />
                                Aplicar al Producto
                            </Button>
                        </>
                    }
                />
            }
        >
            <FormStack>
                    <LabeledContainer
                        label="Valor del Código"
                        suffix={
                            <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                onClick={generateRandomBarcode}
                                title="Generar nuevo código"
                                aria-label="Generar nuevo código"
                                className="h-control-sm w-8 shrink-0"
                            >
                                <RefreshCw className="h-4 w-4" />
                            </Button>
                        }
                    >
                        <Input
                            value={barcodeValue}
                            onChange={(e) => setBarcodeValue(e.target.value)}
                            placeholder="Ingrese el código..."
                            className="font-mono font-bold border-0 focus-visible:ring-0 h-control-sm flex-1"
                        />
                    </LabeledContainer>

                    <div className="flex flex-col items-center justify-center p-6 bg-transparent rounded-md border-2 border-dashed border-border min-h-[160px]">
                        {barcodeValue ? (
                            <svg ref={setRef} className="max-w-full h-auto text-foreground" />
                        ) : (
                            <div className="text-center text-muted-foreground italic text-sm">
                                Ingrese un valor para previsualizar
                            </div>
                        )}
                    </div>
            </FormStack>
        </BaseModal>
    )
}
