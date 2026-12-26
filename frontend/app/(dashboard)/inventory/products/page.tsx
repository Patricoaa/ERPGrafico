import type { Metadata } from "next"
import { ProductClientView } from "@/features/inventory"
import { ToolbarCreateButton } from "@/components/shared"
import { getInventoryProductsSubTab } from "@/features/inventory/navigation"
import { buildMetadataFromTab } from "@/lib/navigation-helpers"

const tabConfig = getInventoryProductsSubTab("products")
export const metadata: Metadata = tabConfig ? buildMetadataFromTab(tabConfig) : { title: "Catálogo de Productos | ERPGrafico" }

// Estática: `?modal=new` lo lee `useCreatePanelRoute` en el cliente. Con `searchParams` aquí, la ruta
// sería dinámica y perdería el prefetch completo (ADR-0247).
export default function ProductsPage() {
  const createAction = <ToolbarCreateButton key="create-product" label="Nuevo Producto" href="/inventory/products?modal=new" />

  return (
    <ProductClientView createAction={createAction} />
  )
}