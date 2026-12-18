"use client";

import { type ReactNode } from "react";
import { FileText, Layers, Plus } from "lucide-react";
import type { WorkOrderFormValues } from "@/types/forms";
import { getDomainConceptTitle, getDomainConceptCode } from "@/lib/entity-registry";
import { ChoiceCard, ChoiceGroup, StepHeader } from "@/components/shared";

interface OriginSelectionStepProps {
  onChoose: (type: "LINKED" | "NONE", defaults: WorkOrderFormValues) => void;
  selected?: "LINKED" | "NONE" | null;
  /** The OT already exists: its origin can no longer change. */
  locked?: boolean;
  headerActions?: ReactNode;
}

export function OriginSelectionStep({
  onChoose,
  selected = null,
  locked = false,
  headerActions,
}: OriginSelectionStepProps) {
  const isLinkedSelected = selected === "LINKED";
  const isNoneSelected = selected === "NONE";

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6">
      <StepHeader
        title="Origen de Fabricación"
        description={
          locked
            ? "Origen ya definido para esta orden de trabajo."
            : `Seleccione cómo desea originar esta ${getDomainConceptTitle('ot').toLowerCase()}: vinculada a una venta o para inventario.`
        }
        icon={Layers}
        rightContent={headerActions}
      />

      {/* Picking navigates: arrow keys only move the focus. */}
      <ChoiceGroup label="Origen de fabricación" columns="grid-cols-1 sm:grid-cols-2" activation="focus" className="min-h-0 flex-1">
        <ChoiceCard
          size="touch"
          icon={FileText}
          title="Vincular a Venta"
          description={`Fabricación bajo demanda para una ${getDomainConceptTitle('ov')} (${getDomainConceptCode('ov')})`}
          selected={isLinkedSelected}
          disabled={locked && !isLinkedSelected}
          onSelect={() => {
            if (locked) return;
            onChoose("LINKED", {
              otType: "LINKED", description: "", sale_order: "", sale_line: "",
              product_description: "", contact_id: "", start_date: null, due_date: null, internal_notes: "",
            } as WorkOrderFormValues);
          }}
        />
        <ChoiceCard
          size="touch"
          icon={Plus}
          title="Producción para Stock"
          description="Fabricación manual para inventario o reposición"
          selected={isNoneSelected}
          disabled={locked && !isNoneSelected}
          onSelect={() => {
            if (locked) return;
            onChoose("NONE", {
              otType: "NONE", description: "", product_id: "", quantity: "",
              uom_id: "", start_date: null, due_date: null, internal_notes: "",
            } as WorkOrderFormValues);
          }}
        />
      </ChoiceGroup>
    </div>
  );
}
