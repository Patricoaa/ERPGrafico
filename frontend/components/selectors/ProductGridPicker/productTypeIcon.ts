import { Boxes, Factory, Wrench, type LucideIcon } from 'lucide-react'

/** Icono de un producto sin foto cuya categoría no tiene icono: el de su tipo. */
export const PRODUCT_TYPE_ICON: Record<string, LucideIcon> = {
    STORABLE: Boxes,
    SERVICE: Wrench,
    MANUFACTURABLE: Factory,
}
