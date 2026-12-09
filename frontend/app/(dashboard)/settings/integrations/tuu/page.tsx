import { type Metadata } from "next"
import { TuuSettingsView } from "@/features/settings"

export const metadata: Metadata = {
    title: "TUU | ERPGrafico",
}

export default function TuuSettingsPage() {
    return <TuuSettingsView />
}
