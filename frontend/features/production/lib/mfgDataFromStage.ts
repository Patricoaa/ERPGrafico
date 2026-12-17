import type { ManufacturingData } from "@/components/shared"
import type { WorkOrder } from "../types"

/** The saved configuration of an order, as the shared manufacturing fields edit it. */
export const mfgDataFromStage = (stageData: WorkOrder["stage_data"]): ManufacturingData => ({
    phases: {
        prepress: stageData?.phases?.prepress ?? false,
        press: stageData?.phases?.press ?? false,
        postpress: stageData?.phases?.postpress ?? false,
    },
    specifications: {
        prepress: stageData?.prepress_specs ?? "",
        press: stageData?.press_specs ?? "",
        postpress: stageData?.postpress_specs ?? "",
    },
    design_needed: stageData?.design_needed ?? false,
    design_files: [],
    existing_design_files: stageData?.design_attachments ?? [],
    folio_enabled: stageData?.folio_enabled ?? false,
    folio_start: stageData?.folio_start ?? "",
    print_type: (stageData?.print_type ?? null) as ManufacturingData["print_type"],
    internal_notes: stageData?.internal_notes ?? "",
    product_description: stageData?.product_description ?? "",
})
