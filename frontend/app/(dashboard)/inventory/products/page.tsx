import type { Metadata } from "next"
import { ProductClientView } from "@/features/inventory"
import { ToolbarCreateButton } from "@/components/shared"
import { getInventoryProductsSubTab } from "@/features/inventory/navigation"
import { buildMetadataFromTab } from "@/lib/navigation-helpers"

const tabConfig = getInventoryProductsSubTab("products")
export const metadata: Metadata = tabConfig ? buildMetadataFromTab(tabConfig) : { title: "Catálogo de Productos | ERPGrafico" }

interface PageProps {
  searchParams: Promise<{ modal?: string }>
}

export default async function ProductsPage({ searchParams }: PageProps) {
  const { modal } = await searchParams

  const createAction = <ToolbarCreateButton key="create-product" label="Nuevo Producto" href="/inventory/products?modal=new" />

  return (
    <>
      <ProductClientView
        externalOpen={modal === 'new'}
        createAction={createAction}
      />
    </>
  )
}