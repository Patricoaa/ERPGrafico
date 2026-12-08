const explicit = process.env.NEXT_PUBLIC_DEBUG_TOOLS

/**
 * Tercera llave del reloj de depuración (ADR-0192): el build de producción no
 * muestra la vista aunque el backend esté mal configurado. No es una frontera de
 * seguridad: el backend sigue siendo la autoridad y devuelve 404 fuera de dev.
 *
 * - Development/test: habilitada por defecto.
 * - Producción: deshabilitada salvo `NEXT_PUBLIC_DEBUG_TOOLS=true` en el build.
 */
export const DEBUG_TOOLS_BUILD_ENABLED =
    explicit === "true" || (explicit !== "false" && process.env.NODE_ENV !== "production")
