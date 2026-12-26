import { redirect } from "next/navigation"

// La LdM ya no tiene listado propio (#823): vive en la pestaña de fabricación del producto.
// Se conserva la ruta para los marcadores antiguos.
export default function BOMsPage() {
    redirect("/inventory/products?v=manufacturable&product_type=MANUFACTURABLE")
}
