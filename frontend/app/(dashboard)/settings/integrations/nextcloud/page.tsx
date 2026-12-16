import { type Metadata } from "next"
import { NextcloudSettingsView } from "@/features/settings"

export const metadata: Metadata = {
    title: "Nextcloud | ERPGrafico",
}

export default function NextcloudSettingsPage() {
    return <NextcloudSettingsView />
}
