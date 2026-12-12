import { PageContainer, PageLayoutSkeleton } from "@/components/shared"

// Frontera de carga de todo el dashboard: se ve mientras llega el layout de un módulo, antes de que
// su propio `loading.tsx` tome el relevo. Solo chrome (ADR-0209): un cuerpo aquí (tarjetas, tabla)
// aparecería en cada cambio de módulo con una silueta que nunca coincide con la página que llega.
// La home `/` solo redirige y dibuja su propio skeleton.
export default function DashboardLoading() {
    return (
        <PageContainer>
            <PageLayoutSkeleton hasToolbar contentType="none" />
        </PageContainer>
    )
}
