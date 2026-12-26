import { Loader2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { fadeInClass } from "@/lib/fade-in-class"

/**
 * Espera de ruta (`loading.tsx`) o de los datos que deciden qué se dibuja (perfil, mes de cierre), neutra a
 * propósito: a esta altura no se conoce la forma de la página
 * y la única silueta la dibuja su contenido (ADR-0247). El indicador solo aparece si la espera se nota.
 */
export function RouteLoading({ label = "Cargando página" }: { label?: string }) {
    return (
        <div role="status" className="flex min-h-0 flex-1 items-center justify-center">
            <span className="sr-only">{label}</span>
            <span aria-hidden className={cn("text-muted-foreground", fadeInClass({ delay: 200, duration: 300 }))}>
                <Loader2 className="size-5 animate-spin motion-reduce:animate-none" />
            </span>
        </div>
    )
}
