import { type Metadata } from "next"
import { RcvSettingsView } from "@/features/settings"

export const metadata: Metadata = {
    title: "SimpleAPI | ERPGrafico",
}

export default function SimpleApiSettingsPage() {
    return <RcvSettingsView />
}
