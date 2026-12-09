import { SettingsSaveBody, SettingsSaveStatusProvider } from "@/components/shared"

/** Fuera del modal también debe verse el estado del autoguardado. */
export default function IntegrationsSettingsLayout({ children }: { children: React.ReactNode }) {
    return (
        <SettingsSaveStatusProvider>
            <SettingsSaveBody>{children}</SettingsSaveBody>
        </SettingsSaveStatusProvider>
    )
}
