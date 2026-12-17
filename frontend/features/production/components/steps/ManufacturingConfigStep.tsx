"use client";

import { useState, useEffect, useMemo, useRef, type ReactNode } from "react";
import { useProduct } from "@/features/inventory";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, type SubmitHandler, type Resolver } from "react-hook-form";
import { format } from "date-fns";
import { toast } from "sonner";
import { CalendarDays, Cog } from "lucide-react";
import { getErrorMessage } from "@/lib/errors"
import { toDate } from "@/lib/utils";
import { getDomainConceptTitle, getDomainConceptMessage } from "@/lib/entity-registry";
import { Form } from "@/components/ui/form";
import type { WorkOrderFormValues, WorkOrderInitialData } from "@/types/forms";
import type { Contact } from "@/features/contacts";
import { useWizardStore } from "../WorkOrderWizardStore";
import type { ManufacturingData } from "@/components/shared";
import {
  FormGrid,
  Section,
  FormStack,
  ManufacturingConfigFields,
  emptyManufacturingData,
  type ManufacturingContact,
  StepHeader,
  ActionConfirmModal,
  LabeledInput,
  SkeletonShell,
} from '@/components/shared';
import { UoMSelector } from "@/components/selectors/UoMSelector";
import { makeWorkOrderSchema } from "@/types/forms";
import { productionApi } from "../../api/productionApi";
import { useIdempotencyKey } from "@/hooks/useIdempotencyKey";
import { useAuth } from "@/contexts/AuthContext";
import { useVatRate } from "@/hooks/useVatRate";
import { useUoMs } from "../../hooks";
import { ManufacturingConfigSummary } from "./ManufacturingConfigSummary";
import { ConfigDateSection } from "../shared/ConfigDateSection";
import { NewDesignFilesSection } from "../shared/NewDesignFilesSection";
import type { WorkOrder } from "../../types";

interface ManufacturingConfigStepProps {
  initialData?: WorkOrderInitialData;
  onSuccess: (workOrderId: number) => void;
  formId?: string;
  headerActions?: ReactNode;
}

export function ManufacturingConfigStep({
  initialData,
  onSuccess,
  formId,
  headerActions,
}: ManufacturingConfigStepProps) {
  const [loading, setLoading] = useState(false);

  // Get data from store
  const {
    chosenOtType,
    selectedSaleOrder: saleOrderId,
    selectedSaleLine: saleLineId,
    selectedProduct: selectedProductId,
    productDescription: productDescriptionFromStore,
    mfgConfig: mfgDataFromStore,
    selectedContact: selectedContactFromStore,
    quantity: quantityFromStore,
    uomId: uomIdFromStore,
    mfgDefaultsFor,
    setMfgConfig,
    setMfgDefaultsFor,
    setSelectedContact,
    setQuantity: setStoreQuantity,
    setUomId: setStoreUomId,
    startDate,
    dueDate,
    setStartDate,
    setDueDate,
  } = useWizardStore();

  const otType = chosenOtType;

  const [mfgData, setMfgData] = useState<ManufacturingData>(
    mfgDataFromStore ?? emptyManufacturingData()
  );
  const selectedContact = selectedContactFromStore;
  const [quantity, setQuantity] = useState<string>(quantityFromStore ?? "");
  const [uomId, setUomId] = useState<string>(uomIdFromStore ?? "");
  const [isCreateConfirmOpen, setIsCreateConfirmOpen] = useState(false);
  const pendingDataRef = useRef<WorkOrderFormValues | null>(null);
  const idempotency = useIdempotencyKey();

  useAuth();
  const formIdValue = formId;
  const { isLoading: isVatLoading } = useVatRate();
  const { data: uoms = [] } = useUoMs();

  // Fetch product details (UoM, mfg flags) when product is selected
  const { product: selectedProduct } = useProduct(
    selectedProductId ? Number(selectedProductId) : null
  );

  const productForUoM = useMemo(() => {
    if (!selectedProduct) return null;
    return {
      id: selectedProduct.id,
      name: selectedProduct.name,
      uom: selectedProduct.uom,
      category: selectedProduct.category_id,
      allowed_sale_uoms: selectedProduct.allowed_sale_uoms,
    };
  }, [selectedProduct]);

  const descriptionRequired =
    otType === "NONE" && selectedProduct?.product_type === "MANUFACTURABLE" && !selectedProduct.has_bom;

  // Set defaults from product when data arrives
  useEffect(() => {
    if (!selectedProduct) return;
    requestAnimationFrame(() => {
      if (selectedProduct.uom) {
        const productUom = String(selectedProduct.uom);
        setUomId((current) => current || productUom);
      }
      // Coming back to the step keeps what was already typed for this product.
      if (mfgDefaultsFor === String(selectedProduct.id)) return;
      setMfgDefaultsFor(String(selectedProduct.id));
      setMfgData(emptyManufacturingData({
        mfg_enable_prepress: selectedProduct.mfg_enable_prepress,
        mfg_enable_press: selectedProduct.mfg_enable_press,
        mfg_enable_postpress: selectedProduct.mfg_enable_postpress,
        mfg_prepress_design: selectedProduct.mfg_prepress_design,
        mfg_prepress_folio: selectedProduct.mfg_prepress_folio,
        mfg_press_offset: selectedProduct.mfg_press_offset,
        mfg_press_digital: selectedProduct.mfg_press_digital,
        mfg_press_special: selectedProduct.mfg_press_special,
      }));
    })
    // Runs when the product arrives; the draft marker is only read, not a trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedProduct]);

  // Mirror the draft into the store so the right rail previews it live.
  useEffect(() => {
    setMfgConfig(mfgData);
  }, [mfgData, setMfgConfig]);

  // Initialize form with current values
  const form = useForm<WorkOrderFormValues>({
    // Safe: discriminated union requires casting through unknown to align resolver/control types
    resolver: zodResolver(makeWorkOrderSchema({ descriptionRequired })) as unknown as Resolver<WorkOrderFormValues>,
    defaultValues: {
      otType,
      description: otType === "LINKED" ? (productDescriptionFromStore ?? "") : (mfgDataFromStore?.product_description ?? ""),
      sale_order: otType === "LINKED" ? (saleOrderId ?? "") : "",
      sale_line: otType === "LINKED" ? (saleLineId ?? "") : "",
      product_description: mfgDataFromStore?.product_description || productDescriptionFromStore || "",
      product_id: otType === "NONE" ? (selectedProductId ?? "") : "",
      contact_id: selectedContact?.id?.toString() ?? "",
      quantity: otType === "NONE" ? (quantityFromStore ?? "") : "",
      uom_id: otType === "NONE" ? (uomIdFromStore ?? "") : "",
      start_date: startDate ?? new Date(),
      due_date: dueDate,
      internal_notes: "",
    } as WorkOrderFormValues,
  });

  // The unit may come from the product and the description from a kept draft: validate what is shown.
  useEffect(() => {
    if (otType !== "NONE") return;
    form.setValue("uom_id", uomId);
    form.setValue("product_description", mfgData.product_description);
  }, [otType, uomId, mfgData.product_description, form]);

  const errors = form.formState.errors as Partial<
    Record<"quantity" | "uom_id" | "product_description", { message?: string }>
  >;

  // Load initial data if provided
  useEffect(() => {
    if (initialData) {
      const isLinked = !!initialData.sale_order;
      requestAnimationFrame(() => {
        form.reset({
          otType: isLinked ? "LINKED" : "NONE",
          description: initialData.description || "",
          sale_order: isLinked ?
            (typeof initialData.sale_order === 'object' ?
              String(initialData.sale_order?.id || '') :
              String(initialData.sale_order || "")) : "",
          sale_line: isLinked ?
            (typeof initialData.sale_line === 'object' ?
              String(initialData.sale_line?.id || "") :
              String(initialData.sale_line || "")) : "",
          product_description: initialData.stage_data?.product_description ?? "",
          product_id: (!isLinked && initialData.product) ? String(initialData.product.id) : "",
          contact_id: initialData.stage_data?.contact_id?.toString() ?? "",
          quantity: isLinked ? "" : (initialData.stage_data?.quantity?.toString() ?? ""),
          uom_id: isLinked ? "" : (initialData.stage_data?.uom_id?.toString() ?? ""),
          start_date: initialData.start_date ?
            toDate(initialData.start_date) : new Date(),
          due_date: initialData.estimated_completion_date ?
            toDate(initialData.estimated_completion_date) :
            (initialData.sale_order_delivery_date ?
              toDate(initialData.sale_order_delivery_date) : null),
          internal_notes: initialData.stage_data?.internal_notes ?? "",
        } as WorkOrderFormValues);

        setMfgData({
          phases: {
            prepress: initialData.stage_data?.phases?.prepress ?? false,
            press: initialData.stage_data?.phases?.press ?? false,
            postpress: initialData.stage_data?.phases?.postpress ?? false,
          },
          specifications: {
            prepress: initialData.stage_data?.prepress_specs ?? "",
            press: initialData.stage_data?.press_specs ?? "",
            postpress: initialData.stage_data?.postpress_specs ?? "",
          },
          design_needed: initialData.stage_data?.design_needed ?? false,
          design_files: [],
          existing_design_files: initialData.stage_data?.design_attachments ?? [],
          folio_enabled: initialData.stage_data?.folio_enabled ?? false,
          folio_start: initialData.stage_data?.folio_start ?? '',
          print_type: (initialData.stage_data?.print_type ?? null) as ManufacturingData['print_type'],
          internal_notes: initialData.stage_data?.internal_notes ?? '',
          product_description: initialData.stage_data?.product_description ?? '',
        });

        setSelectedContact({
          id: Number(initialData.stage_data?.contact_id),
          name: initialData.stage_data?.contact_name || "Contacto",
          tax_id: initialData.stage_data?.contact_tax_id || ""
        } as unknown as Contact);

        setQuantity(isLinked ? "" : (initialData.stage_data?.quantity?.toString() ?? ""));
        setUomId(isLinked ? "" : (initialData.stage_data?.uom_id?.toString() ?? ""));
      })
    }
  }, [initialData, form, setSelectedContact]);

  const contactValue: ManufacturingContact | null = selectedContact
    ? { id: Number(selectedContact.id), name: selectedContact.name, tax_id: selectedContact.tax_id ?? null }
    : null;

  const handleContactChange = (contact: ManufacturingContact | null) => {
    setSelectedContact(contact as unknown as Contact | null);
    form.setValue('contact_id' as never, (contact ? String(contact.id) : "") as never);
  };

  // Handle quantity change (only for MANUAL)
  const handleQuantityChange = (value: string) => {
    setQuantity(value);
    setStoreQuantity(value);
    form.setValue('quantity', value);
  };

  // Handle UoM change (only for MANUAL)
  const handleUomChange = (value: string) => {
    setUomId(value);
    setStoreUomId(value);
    form.setValue('uom_id', value);
  };

  // Handle manufacturing specs change
  const handleMfgChange = (next: ManufacturingData) => {
    setMfgData(next);
    form.setValue('product_description', next.product_description);
    form.setValue('description', next.product_description);
  };

  // Execute the actual API call (used both for direct update and after confirmation)
  const executeSubmit = async (data: WorkOrderFormValues) => {
    setLoading(true);

    try {
      const formData = new FormData();
      formData.append('description', data.description || '');

      if (data.start_date) formData.append('start_date', format(data.start_date, 'yyyy-MM-dd'));
      if (data.due_date) formData.append('estimated_completion_date', format(data.due_date, 'yyyy-MM-dd'));
      if (selectedContact?.id) formData.append('related_contact', selectedContact.id.toString());

      if (data.otType === 'LINKED') {
        formData.append('sale_order', data.sale_order);
        formData.append('sale_line', data.sale_line);
        formData.append('stage_data', JSON.stringify({
          product_description: mfgData.product_description || data.product_description,
          internal_notes: mfgData.internal_notes,
          contact_id: selectedContact?.id,
          contact_name: selectedContact?.name,
          contact_tax_id: selectedContact?.tax_id,
          phases: mfgData.phases,
          specifications: mfgData.specifications,
          prepress_specs: mfgData.specifications.prepress,
          press_specs: mfgData.specifications.press,
          postpress_specs: mfgData.specifications.postpress,
          design_needed: mfgData.design_needed,
          folio_enabled: mfgData.folio_enabled,
          folio_start: mfgData.folio_start,
          print_type: mfgData.print_type,
          design_attachments: [...mfgData.existing_design_files, ...mfgData.design_files.map(f => f.name)],
          quantity: quantityFromStore ?? "",
          uom_id: uomIdFromStore ?? "",
        }));
      } else {
        formData.append('product_id', selectedProductId ?? "");
        formData.append('quantity', quantity);
        formData.append('uom_id', uomId);
        formData.append('stage_data', JSON.stringify({
          product_description: mfgData.product_description,
          internal_notes: mfgData.internal_notes,
          contact_id: selectedContact?.id,
          contact_name: selectedContact?.name,
          contact_tax_id: selectedContact?.tax_id,
          phases: mfgData.phases,
          specifications: mfgData.specifications,
          prepress_specs: mfgData.specifications.prepress,
          press_specs: mfgData.specifications.press,
          postpress_specs: mfgData.specifications.postpress,
          design_needed: mfgData.design_needed,
          folio_enabled: mfgData.folio_enabled,
          folio_start: mfgData.folio_start,
          print_type: mfgData.print_type,
          design_attachments: [...mfgData.existing_design_files, ...mfgData.design_files.map(f => f.name)],
          quantity,
          uom_id: uomId,
        }));
        formData.append('is_manual', 'true');
      }

      // Add design files
      mfgData.design_files.forEach((file, index) => {
        formData.append(`design_file_${index}`, file);
      });

      let workOrderId: number;
      if (initialData?.id) {
        await productionApi.updateWorkOrder(Number(initialData.id), formData);
        toast.success(getDomainConceptMessage('ot', 'updated'));
        workOrderId = Number(initialData.id);
      } else {
        // Files are part of the request: their name and size tell one intent from another.
        const intent = Array.from(formData.entries(), ([key, value]) =>
          [key, typeof value === "string" ? value : `${value.name}:${value.size}`]);
        const data = await productionApi.createWorkOrder(formData, {
          'Idempotency-Key': idempotency.keyFor(intent)
        });
        idempotency.succeeded();
        toast.success(getDomainConceptMessage('ot', 'created'));
        workOrderId = (data as { id: number }).id;
      }

      // References can't travel with the creation: they are linked to the order just saved.
      const nextcloudRefs = (mfgData.design_refs ?? []).flatMap((item) => (item.kind === "nextcloud" ? [{ fileId: item.fileId, path: item.path }] : []));
      if (mfgData.design_needed && nextcloudRefs.length > 0) {
        try {
          await productionApi.addReferences(workOrderId, { nextcloudRefs });
        } catch (error: unknown) {
          toast.error(getErrorMessage(error) || "La OT se guardó, pero no se pudieron adjuntar los archivos de Nextcloud. Agrégalos desde Pre-Impresión.");
        }
      }

      onSuccess?.(workOrderId);
    } catch (error: unknown) {
      console.error("Error saving work order:", error);
      idempotency.failed(error);
      toast.error(getErrorMessage(error) || `Error al guardar la ${getDomainConceptTitle('ot')}`);
    } finally {
      setLoading(false);
    }
  };

  // Submit handler: validate, then show confirmation for creation
  const onSubmit: SubmitHandler<WorkOrderFormValues> = async (data) => {
    if (loading) return;

    // Show confirmation dialog for creation (not update)
    if (!initialData?.id) {
      pendingDataRef.current = data;
      setIsCreateConfirmOpen(true);
      return;
    }

    await executeSubmit(data);
  };

  const handleConfirmCreate = async () => {
    setIsCreateConfirmOpen(false);
    if (pendingDataRef.current) {
      const data = pendingDataRef.current;
      pendingDataRef.current = null;
      await executeSubmit(data);
    }
  };

  // Post-creation: show granular summary instead of the creation form
  if (initialData?.id) {
    return (
      <ManufacturingConfigSummary
        order={initialData as unknown as WorkOrder}
        onSaved={() => onSuccess(Number(initialData.id))}
        headerActions={headerActions}
      />
    )
  }

  const handleFormSubmit = (e: React.FormEvent) => {
    // Safe: discriminated union needs explicit type parameter for handleSubmit
    (form.handleSubmit as (fn: SubmitHandler<WorkOrderFormValues>) => (e: React.FormEvent) => void)(onSubmit)(e)
  }

  return (
    <SkeletonShell isLoading={isVatLoading} ariaLabel="Cargando configuración de fabricación">
      <StepHeader
        title="Configuración de Fabricación"
        description="Defina especificaciones técnicas, fases y requerimientos de producción."
        icon={Cog}
        rightContent={headerActions}
      />
      <Form {...form}>
        <form id={formIdValue} onSubmit={handleFormSubmit} className="py-4">
          <fieldset>
            <FormStack level="sections">
              {/* Manual OTs have no sale line to inherit the volume from */}
              {otType === "NONE" && (
                <FormGrid>
                  <FormGrid.Item span={2}>
                    <LabeledInput
                      label="Cantidad a Fabricar"
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      error={errors.quantity?.message}
                      value={quantity}
                      onChange={(e) => handleQuantityChange(e.target.value)}
                    />
                  </FormGrid.Item>
                  <FormGrid.Item span={2}>
                    <UoMSelector
                      value={uomId}
                      onChange={handleUomChange}
                      uoms={uoms as unknown as Parameters<typeof UoMSelector>[0]['uoms']}
                      product={productForUoM as unknown as Parameters<typeof UoMSelector>[0]['product']}
                      context="sale"
                      variant="standalone"
                      required
                      error={errors.uom_id?.message}
                    />
                  </FormGrid.Item>
                </FormGrid>
              )}

              <ManufacturingConfigFields
                data={mfgData}
                onDataChange={handleMfgChange}
                contact={contactValue}
                onContactChange={handleContactChange}
                descriptionRequired={descriptionRequired}
                descriptionError={errors.product_description?.message}
                designFilesSlot={mfgData.design_needed || mfgData.existing_design_files.length > 0 || mfgData.design_files.length > 0
                  ? <NewDesignFilesSection value={mfgData} onChange={handleMfgChange} />
                  : <></>}
                descriptionAside={
                  <ConfigDateSection
                    label="Fecha de entrega"
                    date={dueDate ?? undefined}
                    onDateChange={(date) => {
                      setDueDate(date ?? null);
                      form.setValue("due_date", date ?? null);
                    }}
                  />
                }
              />

              <Section.Header title="Planificación" icon={CalendarDays} />
              <FormGrid>
                <FormGrid.Item span={2}>
                  <ConfigDateSection
                    label="Fecha de inicio"
                    date={startDate ?? form.getValues("start_date") ?? undefined}
                    onDateChange={(date) => {
                      setStartDate(date ?? null);
                      form.setValue("start_date", date ?? null);
                    }}
                  />
                </FormGrid.Item>
              </FormGrid>
              <LabeledInput
                label="Instrucciones internas"
                as="textarea"
                rows={3}
                value={mfgData.internal_notes}
                onChange={(e) => handleMfgChange({ ...mfgData, internal_notes: e.target.value })}
              />
            </FormStack>
          </fieldset>
        </form>
      </Form>

      <ActionConfirmModal
        open={isCreateConfirmOpen}
        onOpenChange={setIsCreateConfirmOpen}
        title={getDomainConceptMessage('ot', 'create')}
        description={(Object.values(mfgData.phases).some(Boolean) ? "" : "La OT no tiene ninguna fase de producción habilitada. ") + "El producto y la OV no se podrán cambiar después de crear la OT. Las especificaciones y el contacto seguirán editables mientras la etapa correspondiente no haya comenzado. ¿Deseas continuar?"}
        confirmText="Crear orden"
        onConfirm={handleConfirmCreate}
      />
    </SkeletonShell>
  );
}