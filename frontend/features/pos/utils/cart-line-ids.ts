/** `id` de los elementos de una línea del carrito: el pie y el borrado llevan el foco a ellos. */
export function cartLineIds(cartItemId: string) {
    const base = `cart-line-${cartItemId}`
    return { line: base, quantity: `${base}-qty`, note: `${base}-note`, fix: `${base}-fix`, remove: `${base}-remove` }
}

/** Lleva la vista y el foco a lo que resuelve el problema de una línea. */
export function focusCartLine(cartItemId: string): void {
    const ids = cartLineIds(cartItemId)
    document.getElementById(ids.line)?.scrollIntoView?.({ block: "nearest" })
    const target = document.getElementById(ids.fix) ?? document.getElementById(ids.quantity)
    target?.focus({ preventScroll: true })
}
