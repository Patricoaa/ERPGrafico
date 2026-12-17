"use client";

import { useState, type ReactNode } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { BaseProduct } from "@/features/inventory";
import { StaleDataBanner, StepHeader } from '@/components/shared';
import { ProductGridPicker } from '@/components/selectors';
import { useWorkOrderProducts } from "../../hooks/useWorkOrderProducts";
import { useWizardStore } from "../WorkOrderWizardStore";

interface ProductSelectionStepProps {
  onChooseProduct: (
    otType: "LINKED" | "NONE",
    productId: string,
    quantity: string,
    uomId: string,
    productDescription: string
  ) => void;
  initialOtType?: "LINKED" | "NONE" | null;
  initialProductId?: string;
  headerActions?: ReactNode;
}

export function ProductSelectionStep({
  onChooseProduct,
  initialOtType,
  initialProductId,
  headerActions,
}: ProductSelectionStepProps) {
  const [otType] = useState<"LINKED" | "NONE" | null>(
    initialOtType ?? null
  );
  const [searchTerm, setSearchTerm] = useState<string>("");
  const { selectedProduct: draftProductId } = useWizardStore();

  const {
    data,
    isLoading,
    isError,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
  } = useWorkOrderProducts(otType, searchTerm);

  const products = (data?.pages ?? []).flatMap(page => page.results ?? []);

  const selectedId = draftProductId ?? initialProductId;

  const handleProductSelect = (product: BaseProduct) => {
    onChooseProduct(
      otType === "LINKED" ? "LINKED" : "NONE",
      product.id.toString(),
      "",
      product.uom?.toString() ?? "",
      product.name
    );
  };

  if (otType === null) {
    return (
      <div className="text-center py-8">
        <p className="text-muted-foreground">Seleccione el origen de fabricación primero</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col flex-1 min-h-[28rem] space-y-6">
      <StepHeader
        title="Selección de Producto"
        description="Seleccione el producto del catálogo para fabricar y reponer stock."
        icon={Plus}
        rightContent={headerActions}
      />

      <div className="flex flex-col flex-1 min-h-0">

        {isError && <StaleDataBanner />}

          <div className="flex flex-col flex-1 min-h-0">
            {isLoading && products.length === 0 ? (
              <div className="flex-1 flex items-center justify-center py-8">
                <p className="text-muted-foreground">Cargando productos...</p>
              </div>
            ) : (
              <ProductGridPicker
                products={products}
                categories={[]}
                searchTerm={searchTerm}
                onSearchChange={setSearchTerm}
                onSelectCategory={() => { }}
                selectedCategoryId={null}
                onProductClick={handleProductSelect}
                priceRenderer={() => null}
                selectedProductIds={selectedId ? new Set([Number(selectedId)]) : undefined}
              />
            )}
            {hasNextPage && (
              <Button type="button" variant="ghost" size="sm" className="mt-2 self-center" disabled={isFetchingNextPage} onClick={() => void fetchNextPage()}>
                {isFetchingNextPage ? "Cargando..." : "Cargar más productos"}
              </Button>
            )}
          </div>
      </div>
    </div>
  );
}
