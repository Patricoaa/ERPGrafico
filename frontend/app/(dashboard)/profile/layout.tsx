import { PageContainer, PageHeader } from "@/components/shared"
import { ProfileRouteProvider } from "@/features/profile"

export default function ProfileLayout({ children }: { children: React.ReactNode }) {
    return (
        <PageContainer className="flex flex-col">
            <PageHeader title="Perfil" description="Tu cuenta, tus datos y tus preferencias." iconName="user" variant="minimal" />
            <div className="flex-1 min-h-0 flex flex-col">
                <ProfileRouteProvider>{children}</ProfileRouteProvider>
            </div>
        </PageContainer>
    )
}
