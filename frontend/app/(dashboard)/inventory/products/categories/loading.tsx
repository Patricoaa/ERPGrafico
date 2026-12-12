import { PageLayoutSkeleton } from "@/components/shared"

// Solo chrome: el cuerpo lo dibuja `Collection.View` (ADR-0209). Sombrea el `loading.tsx` de
// `inventory/products`, que declara cuerpo de tabla para la página de productos.
export default function Loading() {
    return <PageLayoutSkeleton hasToolbar contentType="none" />
}
