import { errorKind, errorStatus } from "@/lib/errors"

/**
 * `true` si un cobro falló sin respuesta de la app, y la venta pudo quedar registrada: corte de red,
 * error del proxy (502-504, 52x de Cloudflare) o 425 (el primer intento sigue en curso). El reintento
 * debe llevar la misma clave de idempotencia; con cualquier otra respuesta hace falta una nueva.
 */
export function isUnconfirmedCharge(error: unknown): boolean {
    const status = errorStatus(error) ?? 0
    return errorKind(error) === "network" || status === 425 || status > 500
}
