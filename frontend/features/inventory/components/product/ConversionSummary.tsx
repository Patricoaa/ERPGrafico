import { Banner, Section } from "@/components/shared"

interface ConversionSummaryProps {
    productName: string
    templateName: string
    /** Nombre que tomará el producto; `null` mientras falten sus valores. */
    variantName: string | null
    created: number
}

/** Qué cambia y qué se conserva al convertir un producto existente (ADR-0241). */
export function ConversionSummary({ productName, templateName, variantName, created }: ConversionSummaryProps) {
    return (
        <>
            <Section.Header title="Qué cambia" />
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                <li>{variantName ? `«${productName}» pasa a ser la variante «${variantName}».` : `«${productName}» pasa a ser una variante.`} Conserva su stock, SKU, códigos, LdM, costo e historial.</li>
                <li>{`Se crea la plantilla «${templateName}», que toma su precio, sus reglas de precio y los favoritos. El precio de venta no cambia.`}</li>
                {created > 0 && <li>{created === 1 ? "La variante nueva empieza con el mismo precio, sin stock, costo ni LdM." : `Las ${created} variantes nuevas empiezan con el mismo precio, sin stock, costo ni LdM.`}</li>}
            </ul>
            <Banner tone="warning">La conversión no se puede deshacer.</Banner>
        </>
    )
}
