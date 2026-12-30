import type { CheckoutDeliveryData, SaleOrderLine } from "../../types"
import { productIdOf } from "../../entity-view/checkoutDelivery.entity"

export type PartialQuantity = NonNullable<CheckoutDeliveryData["partialQuantities"]>[number]

/**
 * What the user chose for the line at `index`. The same product may be in several lines, so the
 * position tells them apart; the product discards a choice made before the cart changed.
 */
export const partialQuantityOf = (
    partials: PartialQuantity[] | undefined,
    lines: SaleOrderLine[],
    index: number,
): PartialQuantity | undefined =>
    partials?.find((pq) => pq.lineIndex === index && pq.productId === productIdOf(lines[index]))

/**
 * `immediate_lines` of the checkout: what ships now. A saved order is addressed by its line ids; a
 * new sale has none yet, so by the position of each line in `order_data.lines`.
 */
export const immediateLinesPayload = (
    partials: PartialQuantity[] | undefined,
    lines: SaleOrderLine[],
    isSavedOrder: boolean,
) =>
    lines.flatMap((line, index) => {
        const chosen = partialQuantityOf(partials, lines, index)
        if (!chosen || chosen.dispatchedQty <= 0) return []
        return [{
            ...(isSavedOrder ? { line_id: line.line_id } : { line_index: index }),
            product_id: chosen.productId,
            quantity: chosen.dispatchedQty,
            uom: chosen.uom,
        }]
    })
