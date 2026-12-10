"use client";

import { useState, useEffect, useMemo } from "react";
import Image from "next/image";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  useVariants,
  useVariantsCount,
  useVariantUnitPrices,
  useCreateVariant,
  useUpdateVariant,
  useImportVariantRow,
  useDeleteVariant,
} from "@/features/variants/hooks";
import { toast } from "@/components/ui/Toast";
import { useProducts } from "@/features/products/hooks";
import { getAdminProducts } from "@/features/products/api/get-products";
import { getAdminStyleList } from "@/features/styles/api/get-styles";
import { useConfiguredAttributesForProduct } from "@/features/attributes/hooks/use-attributes";
import { ExcelImportDialog, type ImportColumn } from "@/components/common/ExcelImportDialog";
import { NoImagePlaceholder } from "@/components/common/NoImagePlaceholder";
import { MissingImageBanner } from "@/components/common/MissingImageBanner";
import { importVariantRowSchema } from "@/features/variants/validations/admin-variant.schema";
import { formatMeasurementLabel } from "@/features/variants/utils/measurement.util";
import { DataTable } from "@/components/admin/data-table/DataTable";
import {
  AdminPageHeader,
  AdminContent,
} from "@/components/admin/AdminPageHeader";
import { AdminTableSkeleton } from "@/components/admin/AdminTableSkeleton";
import { ErrorState } from "@/components/ui/error-state";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { FormModal } from "@/components/common/FormModal";
import { SearchInput } from "@/components/ui/search-input";
import { ClearFiltersButton } from "@/components/common/clear-filters-button";
import { ExportButton } from "@/components/common/export-button";
import { exportDataToCsv } from "@/lib/export-csv";
import {
  Plus,
  Pencil,
  Trash2,
  Package,
  Check,
  ImageIcon,
  Eye,
  LayoutList,
  LayoutGrid,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  Filter,
  Loader2,
  AlertCircle,
  Upload,
} from "lucide-react";
import type { ColumnDef } from "@tanstack/react-table";
import type { AdminVariantResponse } from "@/features/variants/types";
import {
  VariantForm,
  VariantImageUploader,
  VariantCard,
  VariantCustomerPreviewModal,
  VariantUnitPriceList,
} from "@/features/variants/components";
import { CanAct } from "@/features/access";

type ViewMode = "table" | "cards";

function parseVariantImportBool(
  val: unknown,
  fieldLabel: string,
  fallback: boolean
): { value: boolean } | { error: string } {
  if (val === undefined || val === null || String(val).trim() === "") {
    return { value: fallback };
  }
  const normalized = String(val).trim().toLowerCase();
  if (normalized === "yes" || normalized === "true" || normalized === "1") {
    return { value: true };
  }
  if (normalized === "no" || normalized === "false" || normalized === "0") {
    return { value: false };
  }
  return { error: `Invalid ${fieldLabel} value "${String(val)}". Use Yes or No.` };
}

export default function AdminVariantsPage() {
  const [search, setSearch] = useState("");
  const [selectedProductFilter, setSelectedProductFilter] =
    useState<string>("");
  const [viewMode, setViewMode] = useState<ViewMode>("table");

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);

  const [deleteTarget, setDeleteTarget] = useState<{
    productUuid: string;
    variantUuid: string;
  } | null>(null);

  // Add Stepper State
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [selectedImportProductId, setSelectedImportProductId] = useState<string>("");
  const [createStep, setCreateStep] = useState<1 | 2 | 3 | 4>(1);
  const [createdVariant, setCreatedVariant] = useState<{
    id: string;
    productId: string;
    name: string;
    variantData?: AdminVariantResponse | null;
  } | null>(null);

  // Edit State & Tabs
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editTab, setEditTab] = useState<"details" | "pricing" | "images">("details");
  const [selectedVariant, setSelectedVariant] =
    useState<AdminVariantResponse | null>(null);

  // Customer Preview Modal State
  const [previewVariant, setPreviewVariant] =
    useState<AdminVariantResponse | null>(null);
  const [onlyMissingImage, setOnlyMissingImage] = useState(false);

  useEffect(() => {
    setPage(1);
  }, [search, selectedProductFilter]);

  const { data: counts, refetch: refetchCounts } = useVariantsCount({
    search: search || undefined,
    productIds: selectedProductFilter ? [selectedProductFilter] : undefined,
  });

  const missingImageCount = counts?.withoutImage ?? 0;
  const activeMissingImageFilter =
    onlyMissingImage && (counts === undefined || missingImageCount > 0);

  // Main Variants Query
  const { data, isLoading, error, refetch } = useVariants({
    page,
    pageSize,
    search: search || undefined,
    productIds: selectedProductFilter ? [selectedProductFilter] : undefined,
    ...(activeMissingImageFilter ? { missingImage: true } : {}),
  });

  // Reference queries
  const { data: productsData } = useProducts({ pageSize: 100 });

  // Reference datasets for the Bulk Variant Import modal (fetched lazily only while open).
  const { data: allProductsForImport, isLoading: isLoadingImportProducts } = useQuery({
    queryKey: ["admin", "products", "all-for-variant-import"],
    enabled: isImportOpen,
    staleTime: 60 * 1000,
    queryFn: async () => {
      const first = await getAdminProducts({ page: 1, pageSize: 100, isActive: true, sortBy: "name", sortOrder: "asc" });
      const list = [...(first.data ?? [])];
      const totalPages = first.meta?.totalPages ?? 1;
      for (let p = 2; p <= totalPages; p++) {
        const res = await getAdminProducts({ page: p, pageSize: 100, isActive: true, sortBy: "name", sortOrder: "asc" });
        list.push(...(res.data ?? []));
      }
      return list;
    },
  });

  const { data: allStylesForImport, isLoading: isLoadingImportStyles } = useQuery({
    queryKey: ["admin", "styles", "all-for-variant-import"],
    enabled: isImportOpen,
    staleTime: 60 * 1000,
    queryFn: async () => {
      const first = await getAdminStyleList({ page: 1, pageSize: 100, isActive: true });
      const list = [...(first.data ?? [])];
      const totalPages = first.meta?.totalPages ?? 1;
      for (let p = 2; p <= totalPages; p++) {
        const res = await getAdminStyleList({ page: p, pageSize: 100, isActive: true });
        list.push(...(res.data ?? []));
      }
      return list;
    },
  });

  const {
    data: configuredProductAttributes,
    isLoading: isLoadingImportProductAttributes,
  } = useConfiguredAttributesForProduct(
    isImportOpen && selectedImportProductId ? selectedImportProductId : null
  );

  const createMutation = useCreateVariant();
  const updateMutation = useUpdateVariant();
  const importMutation = useImportVariantRow();
  const deleteMutation = useDeleteVariant();

  // Unit prices for the newly created item in the modal stepper
  const { data: createdVariantPrices = [] } = useVariantUnitPrices(
    createdVariant?.productId || null,
    createdVariant?.id || null
  );
  const hasCreatedPrices = createdVariantPrices.length > 0;

  const variants = data?.data ?? [];
  const products = productsData?.data ?? [];

  const importProducts = useMemo(
    () => (allProductsForImport ?? []).filter((p) => p.isActive !== false),
    [allProductsForImport]
  );
  const importStyles = useMemo(
    () => (allStylesForImport ?? []).filter((s) => s.isActive !== false),
    [allStylesForImport]
  );

  const sortedImportProducts = useMemo(
    () => [...importProducts].sort((a, b) => a.name.localeCompare(b.name)),
    [importProducts]
  );
  const sortedImportStyles = useMemo(
    () => [...importStyles].sort((a, b) => a.name.localeCompare(b.name)),
    [importStyles]
  );

  const selectedImportProduct = useMemo(
    () => sortedImportProducts.find((p) => p.id === selectedImportProductId) ?? null,
    [sortedImportProducts, selectedImportProductId]
  );
  const selectedProductStyles = useMemo(
    () =>
      selectedImportProductId
        ? sortedImportStyles.filter((s) => s.productId === selectedImportProductId)
        : [],
    [sortedImportStyles, selectedImportProductId]
  );
  const selectedProductStyleNames = useMemo(
    () => selectedProductStyles.map((s) => s.name),
    [selectedProductStyles]
  );
  const productLookupEntries = useMemo(
    () =>
      selectedImportProduct
        ? [{ key: selectedImportProduct.name, value: selectedImportProduct.slug }]
        : [],
    [selectedImportProduct]
  );
  const styleLookupEntries = useMemo(
    () => selectedProductStyles.map((s) => ({ key: s.name, value: s.slug })),
    [selectedProductStyles]
  );
  const orderedImportAttributes = useMemo(() => {
    if (!selectedImportProductId) return [];
    const list = configuredProductAttributes ?? [];
    const priority = (attr: (typeof list)[number]) => {
      const name = attr.name.trim().toLowerCase();
      const slug = attr.slug.trim().toLowerCase();
      if (attr.type === "color" || name === "color" || name === "colour" || slug === "color") {
        return 0;
      }
      if (name === "size" || slug === "size") return 1;
      return 2;
    };
    return [...list].sort(
      (a, b) =>
        priority(a) - priority(b) ||
        a.sortOrder - b.sortOrder ||
        a.name.localeCompare(b.name)
    );
  }, [selectedImportProductId, configuredProductAttributes]);

  const variantImportColumns = useMemo<ImportColumn[]>(() => {
    const sampleStyle1 = selectedProductStyles[0];
    const sampleStyle2 = selectedProductStyles[1] ?? selectedProductStyles[0];
    const sampleProdName = selectedImportProduct?.name ?? "";
    const sampleProdSlug = selectedImportProduct?.slug ?? "";

    const activeValuesOf = (attr: (typeof orderedImportAttributes)[number]) =>
      attr.values.filter((v) => v.isActive !== false).map((v) => v.value);

    const firstColorAttr = orderedImportAttributes.find(
      (a) => a.type === "color" || a.name.trim().toLowerCase() === "color"
    );
    const firstColorVals = firstColorAttr ? activeValuesOf(firstColorAttr) : [];
    const sampleColor1 = firstColorVals[0] ?? "BLACK";
    const sampleColor2 = firstColorVals[1] ?? firstColorVals[0] ?? "WHITE";
    const toCodePart = (raw: string) =>
      raw
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "");

    const prodPrefix = sampleProdSlug ? `${sampleProdSlug.toUpperCase()}_` : "";
    const sampleItemCode1 = `${prodPrefix}${toCodePart(sampleColor1) || "ITEM_1"}`;
    const sampleItemCode2 = `${prodPrefix}${toCodePart(sampleColor2) || "ITEM_2"}`;

    return [
      {
        key: "product",
        header: "Product Name",
        required: true,
        info: "Pre-scoped to the selected Product above.",
        options: sampleProdName ? [sampleProdName] : [],
        samples: sampleProdName ? [sampleProdName, sampleProdName] : [],
      },
      {
        key: "productCode",
        header: "Product Code",
        readOnlyLookup: {
          sourceKey: "product",
          entries: productLookupEntries,
        },
        info: "Auto-fills from Product Name (read-only).",
        samples: sampleProdSlug ? [sampleProdSlug, sampleProdSlug] : [],
      },
      {
        key: "style",
        header: "Style",
        required: true,
        info: "Select an existing Style belonging to this Product.",
        options: selectedProductStyleNames,
        samples: sampleStyle1
          ? [sampleStyle1.name, (sampleStyle2 ?? sampleStyle1).name]
          : [],
      },
      {
        key: "styleCode",
        header: "Style Code",
        readOnlyLookup: {
          sourceKey: "style",
          entries: styleLookupEntries,
        },
        info: "Auto-fills from Style (read-only).",
        samples: sampleStyle1
          ? [sampleStyle1.slug, (sampleStyle2 ?? sampleStyle1).slug]
          : [],
      },
      ...orderedImportAttributes.map((attr): ImportColumn => {
        const vals = activeValuesOf(attr);
        const isRequired =
          attr.isRequired || (attr.variationLevel === "SKU" && vals.length > 0);
        return {
          key: `attr_${attr.id}`,
          header: attr.name,
          required: isRequired,
          info: `Select ${attr.name} from the dropdown${isRequired ? " (required for this product)" : ""}.`,
          options: vals,
          samples: [vals[0] ?? "", vals[1] ?? vals[0] ?? ""],
        };
      }),
      {
        key: "slug",
        header: "Item Code",
        required: true,
        info: "Required unique item code (uppercase with underscores, max 255 characters).",
        samples: [sampleItemCode1, sampleItemCode2],
      },
      {
        key: "isFeatured",
        header: "Featured Item",
        info: "Yes or No (defaults to No).",
        options: ["Yes", "No"],
        samples: ["No", "Yes"],
      },
      {
        key: "sku",
        header: "SKU",
        required: true,
        info: "Required unique SKU code (max 100 characters).",
        samples: ["SKU-SAMPLE-01", "SKU-SAMPLE-02"],
      },
      {
        key: "defaultPrice",
        header: "Price (₹)",
        type: "number",
        info: "Optional price (>= 0). Leave blank to use the Style's base price.",
        samples: [
          sampleStyle1?.basePrice ?? 1299,
          sampleStyle2?.basePrice ?? 1799,
        ],
      },
      {
        key: "initialStock",
        header: "Stock",
        type: "number",
        info: "Optional whole number >= 0 (defaults to 0).",
        samples: [10, 10],
      },
      {
        key: "activate",
        header: "Active",
        info: "Yes or No (defaults to Yes).",
        options: ["Yes", "No"],
        samples: ["Yes", "Yes"],
      },
    ];
  }, [
    selectedImportProduct,
    selectedProductStyles,
    selectedProductStyleNames,
    productLookupEntries,
    styleLookupEntries,
    orderedImportAttributes,
  ]);

  const totalItems = data?.meta?.total ?? variants.length;
  const totalPages =
    data?.meta?.totalPages ?? Math.max(1, Math.ceil(totalItems / pageSize));

  // Options for form dropdowns & filter
  const productOptions = useMemo(() => {
    return products.map((p: any) => ({
      value: p.id,
      label: p.name,
      slug: p.slug,
      categoryId: p.categoryId,
      gender: p.gender,
    }));
  }, [products]);

  const productFilterOptions = useMemo(() => {
    return [
      { value: "", label: "All Products" },
      ...productOptions,
    ];
  }, [productOptions]);

  const handleClearFilters = () => {
    setSearch("");
    setSelectedProductFilter("");
    setOnlyMissingImage(false);
    setPage(1);
  };

  const hasActiveFilters =
    search.trim() !== "" ||
    selectedProductFilter !== "" ||
    activeMissingImageFilter;

  const syncAfterMutation = async (stepBackOnEmpty = false) => {
    if (stepBackOnEmpty && variants.length === 1 && page > 1) {
      setPage(page - 1);
    }
    refetch();
    const countsRes = await refetchCounts();
    if (onlyMissingImage && (countsRes.data?.withoutImage ?? 0) === 0) {
      setOnlyMissingImage(false);
      setPage(1);
    }
  };

  const handleToggleStatus = async (
    variant: AdminVariantResponse,
    nextActive: boolean
  ) => {
    if (nextActive && (!variant.unitPrices || variant.unitPrices.length === 0)) {
      toast.error(
        "Cannot activate item",
        "Please add at least one unit price before activating this item for customers."
      );
      return;
    }
    try {
      await updateMutation.mutateAsync({
        productUuid: variant.productId,
        variantUuid: variant.id,
        data: { isActive: nextActive },
      });
      refetch();
    } catch (err: any) {
      console.error("Failed to toggle Items status", err);
      toast.error(
        "Status not changed",
        err?.message || "Please add at least one unit price first."
      );
    }
  };

  const columns: ColumnDef<AdminVariantResponse>[] = [
    {
      accessorKey: "primaryImage",
      header: "Image",
      cell: ({ row }) => {
        const imageUrl = row.original.primaryImage;
        return imageUrl ? (
          <div className="relative h-12 w-12 flex-shrink-0 overflow-hidden rounded-xl border border-[var(--color-neutral-200)] bg-[var(--color-neutral-100)]">
            <Image
              src={imageUrl}
              alt={row.original.variantName || "Variant"}
              fill
              className="object-cover"
            />
          </div>
        ) : (
          <NoImagePlaceholder size={48} />
        );
      },
    },
    {
      accessorKey: "productName",
      header: "Product",
      cell: ({ row }) => (
        <div>
          <p className="font-semibold text-[var(--color-neutral-900)]">
            {row.original.productName || "—"}
          </p>
        </div>
      ),
    },
    {
      accessorKey: "variantName",
      header: "Item & SKU",
      cell: ({ row }) => (
        <Link
          href={`/admin/dashboard/variants/${encodeURIComponent(
            row.original.id
          )}?productId=${encodeURIComponent(row.original.productId)}`}
          className="group block cursor-pointer"
          title="View Variant Details"
        >
          <p className="font-medium text-[var(--color-neutral-900)] group-hover:text-secondary-600 transition-colors">
            {row.original.variantName || "—"}
          </p>
          <p className="text-xs text-[var(--color-neutral-500)] mt-0.5 font-mono">
            {row.original.sku}
          </p>
        </Link>
      ),
    },
    {
      accessorKey: "measurement",
      header: "Pack Sizes",
      cell: ({ row }) => {
        const prices = row.original.unitPrices ?? [];
        if (prices.length === 0) {
          return <span className="text-[var(--color-neutral-400)] text-xs italic">No sizes added</span>;
        }
        const m = row.original.measurement;
        const typeBadgeStyles =
          m?.type === "weight"
            ? "bg-[var(--color-primary-50)] text-[var(--color-primary-700)] border-[var(--color-primary-200)]"
            : m?.type === "volume"
              ? "bg-blue-50 text-blue-700 border-blue-200"
              : "bg-amber-50 text-amber-700 border-amber-200";

        return (
          <div className="flex items-center gap-1.5 flex-wrap">
            {m && (
              <>
                <span className="font-semibold text-[var(--color-neutral-800)]">
                  {prices[0]?.sizeValue || formatMeasurementLabel(m)}
                </span>
                <span
                  className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase border ${typeBadgeStyles}`}
                >
                  {m.type}
                </span>
              </>
            )}
            {prices.length > 1 && (
              <span
                className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-neutral-100 text-neutral-600 border border-neutral-200"
                title={prices.map((p) => p.sizeValue || formatMeasurementLabel(p.measurement) || `${p.measurement.value} ${p.measurement.unit}`).join(", ")}
              >
                +{prices.length - 1} more size{prices.length - 1 > 1 ? "s" : ""}
              </span>
            )}
          </div>
        );
      },
    },
    {
      accessorKey: "basePrice",
      header: "Price",
      cell: ({ row }) => {
        const prices = (row.original.unitPrices ?? []).map((p) => p.basePrice);
        if (prices.length === 0) {
          return <span className="text-[var(--color-neutral-400)] text-xs italic">—</span>;
        }
        const min = Math.min(...prices);
        const max = Math.max(...prices);
        return (
          <span className="text-[var(--color-neutral-700)] font-medium">
            {min === max ? `₹${min}` : `₹${min} – ₹${max}`}
          </span>
        );
      },
    },
    {
      accessorKey: "outOfStock",
      header: "Stock",
      cell: ({ row }) => {
        const isOutOfStock = Boolean(row.original.outOfStock);

        return (
          <span
            className={`inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap ${
              !isOutOfStock ? "text-emerald-700" : "text-red-600"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                !isOutOfStock ? "bg-emerald-500" : "bg-red-500"
              }`}
              aria-hidden="true"
            />
            <span>{!isOutOfStock ? "In Stock" : "Out of Stock"}</span>
          </span>
        );
      },
    },
    {
      accessorKey: "isActive",
      header: "Status",
      cell: ({ row }) => {
        const isActive = Boolean(row.original.isActive);
        const isRowPending =
          updateMutation.isPending &&
          updateMutation.variables?.variantUuid === row.original.id;

        return (
          <button
            type="button"
            onClick={() => handleToggleStatus(row.original, !isActive)}
            disabled={isRowPending}
            title={isActive ? "Click to set Inactive" : "Click to set Active"}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold cursor-pointer border transition-all hover:opacity-80 active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed ${isActive
                ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                : "bg-red-50 text-red-700 border-red-200 hover:bg-red-100"
              }`}
          >
            {isRowPending && <Loader2 className="w-3 h-3 animate-spin" />}
            {isActive ? "Active" : "Inactive"}
          </button>
        );
      },
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => (
        <div className="flex items-center justify-center gap-1.5">
          <Link
            href={`/admin/dashboard/variants/${encodeURIComponent(
              row.original.id
            )}?productId=${encodeURIComponent(row.original.productId)}`}
            className="inline-flex items-center justify-center h-8 w-8 rounded-md text-[var(--color-neutral-500)] hover:bg-neutral-100 hover:text-neutral-900 transition-colors"
            title="View full details"
          >
            <Eye className="h-4 w-4" />
          </Link>

          <CanAct action="UPDATE">
            <Button
              variant="ghost"
              size="icon"
              title="Edit item (details, pricing & images)"
              onClick={() => {
                setSelectedVariant(row.original);
                setEditTab("details");
                setIsEditOpen(true);
              }}
            >
              <Pencil className="h-4 w-4 text-[var(--color-neutral-500)]" />
            </Button>
          </CanAct>

          <CanAct action="DELETE">
            <Button
              variant="ghost"
              size="icon"
              title="Delete item"
              onClick={() =>
                setDeleteTarget({
                  productUuid: row.original.productId,
                  variantUuid: row.original.id,
                })
              }
            >
              <Trash2 className="h-4 w-4 text-[var(--color-error-600)]" />
            </Button>
          </CanAct>
        </div>
      ),
    },
  ];

  const handleCloseCreateModal = () => {
    setIsCreateOpen(false);
    setCreateStep(1);
    setCreatedVariant(null);
    void syncAfterMutation();
  };

  // Check permission / auth errors FIRST — before isLoading — so that even when
  // keepPreviousData is active and stale data exists, a permission error takes
  // priority over rendering the table with stale data.
  if (error) {
    const errMsg = (error as { message?: string })?.message ?? "";
    const isPermissionError =
      errMsg.toLowerCase().includes("permission") ||
      errMsg.toLowerCase().includes("unauthorized") ||
      (error as { status?: number })?.status === 403;

    if (isPermissionError) {
      return (
        <div className="flex flex-1 min-h-0 flex-col">
          <AdminPageHeader
            title="Product Items Management"
            description="Manage product Items, sizing, packaging, pricing, SKUs, and images with realistic customer card preview."
          />
          <AdminContent>
            <div className="flex flex-col items-center justify-center py-24 gap-4 text-center">
              <div className="rounded-full bg-red-50 p-5">
                <svg
                  className="h-10 w-10 text-red-400"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={1.5}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z"
                  />
                </svg>
              </div>
              <h2 className="text-lg font-semibold text-neutral-800">
                Access Denied
              </h2>
              <p className="text-sm text-neutral-500 max-w-sm">
                You don&apos;t have permission to view Colors &amp; Items. Please contact your administrator.
              </p>
            </div>
          </AdminContent>
        </div>
      );
    }

    return (
      <ErrorState
        message="Failed to load product Items"
        onRetry={() => refetch()}
      />
    );
  }

  if (isLoading && !data) {
    return <AdminTableSkeleton />;
  }

  const startEntry = totalItems > 0 ? (page - 1) * pageSize + 1 : 0;
  const endEntry = totalItems > 0 ? Math.min(page * pageSize, totalItems) : 0;

  return (
    <div className="flex flex-1 min-h-0 flex-col">
      <AdminPageHeader
        title="Product Items Management"
        description="Manage product Items, sizing, packaging, pricing, SKUs, and images with realistic customer card preview."
      />

      <AdminContent className="flex-1 min-h-0">
        <div className="flex h-full flex-col bg-[var(--color-background)] py-1 rounded-2xl">
          {/* Controls Header */}
          <div className="flex-shrink-0 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
              <SearchInput
                placeholder="Search Items by name, SKU..."
                value={search}
                onSearch={(val) => {
                  setSearch(val);
                  setPage(1);
                }}
                className="w-full max-w-md"
              />

              <div className="w-full sm:w-64">
                <Select
                  value={selectedProductFilter}
                  onChange={(e) => setSelectedProductFilter(e.target.value)}
                  options={productFilterOptions}
                  placeholder="All Products"
                  className="h-11 rounded-xl"
                />
              </div>

              {hasActiveFilters && <ClearFiltersButton onClick={handleClearFilters} />}
            </div>

            <div className="flex items-center gap-3">
              {/* View Mode Toggle: Table View vs Customer Card View */}
              <div className="flex items-center bg-cream-200 border border-cream-border p-1 rounded-xl shadow-2xs">
                <button
                  type="button"
                  onClick={() => setViewMode("table")}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${viewMode === "table"
                    ? "bg-[var(--color-primary-500)] text-white shadow-xs"
                    : "text-neutral-600 hover:text-neutral-900"
                    }`}
                  title="Table List View"
                >
                  <LayoutList className="h-4 w-4" />
                  <span className="hidden sm:inline">Table View</span>
                </button>

                <button
                  type="button"
                  onClick={() => setViewMode("cards")}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${viewMode === "cards"
                    ? "bg-[var(--color-primary-500)] text-white shadow-xs"
                    : "text-neutral-600 hover:text-neutral-900"
                    }`}
                  title="Storefront Customer Card View"
                >
                  <LayoutGrid className="h-4 w-4" />
                  <span className="hidden sm:inline">Card View</span>
                </button>
              </div>

              <ExportButton
                onClick={() =>
                  exportDataToCsv(
                    variants,
                    "items",
                    [
                      { header: "Product", accessor: (v) => v.productName || v.styleName || "-" },
                      { header: "Variant Name", accessor: (v) => v.variantName || "-" },
                      { header: "SKU", accessor: (v) => v.sku || "-" },
                      {
                        header: "Pack Sizes",
                        accessor: (v) => {
                          const prices = v.unitPrices ?? [];
                          if (prices.length > 0) {
                            return (
                              prices
                                .map((p) => p.sizeValue || formatMeasurementLabel(p.measurement) || `${p.measurement?.value ?? ""} ${p.measurement?.unit ?? ""}`.trim())
                                .filter(Boolean)
                                .join(", ") || "-"
                            );
                          }
                          return v.measurement ? formatMeasurementLabel(v.measurement) : "-";
                        },
                      },
                      {
                        header: "Price",
                        accessor: (v) => {
                          const prices = (v.unitPrices ?? [])
                            .map((p) => p.basePrice)
                            .filter((p) => typeof p === "number");
                          if (prices.length > 0) {
                            const min = Math.min(...prices);
                            const max = Math.max(...prices);
                            return min === max ? `₹${min}` : `₹${min} - ₹${max}`;
                          }
                          return typeof v.basePrice === "number" ? `₹${v.basePrice}` : "-";
                        },
                      },
                      { header: "Stock", accessor: (v) => (v.outOfStock ? "Out of Stock" : "In Stock") },
                      { header: "Status", accessor: (v) => (v.isActive ? "Active" : "Inactive") },
                    ]
                  )
                }
                disabled={!variants.length}
                className="h-11"
              />

              <CanAct action="CREATE">
                <Button
                  variant="outline"
                  onClick={() => {
                    setSelectedImportProductId(selectedProductFilter || "");
                    setIsImportOpen(true);
                  }}
                  className="h-11 rounded-xl px-5 text-sm font-semibold"
                >
                  <Upload className="mr-2 h-4 w-4" />
                  Import
                </Button>

                <Button
                  onClick={() => {
                    setCreateStep(1);
                    setCreatedVariant(null);
                    setIsCreateOpen(true);
                  }}
                  className="h-11 rounded-xl bg-stone-900 hover:bg-stone-800 text-[#D4AF37] border border-[#D4AF37]/30 shadow-xs px-5 text-sm font-semibold transition-colors cursor-pointer"
                >
                  <Plus className="mr-2 h-4 w-4 text-[#D4AF37]" />
                  Add Variant
                </Button>
              </CanAct>
            </div>
          </div>

          <MissingImageBanner
            count={missingImageCount}
            noun="variants"
            showingOnly={activeMissingImageFilter}
            onShowOnly={() => {
              setOnlyMissingImage(true);
              setPage(1);
            }}
            onClearFilter={() => {
              setOnlyMissingImage(false);
              setPage(1);
            }}
          />

          {/* VIEW RENDERER: Table View vs Customer Card View */}
          <div className="mt-6 flex-1 min-h-0 flex flex-col">
            {viewMode === "table" ? (
              <DataTable
                columns={columns}
                data={variants}
                pageSize={pageSize}
                pageSizeOptions={[10, 12, 20, 30, 50]}
                page={page}
                totalPages={totalPages}
                totalItems={totalItems}
                onPageChange={setPage}
                onPageSizeChange={(newPageSize) => {
                  setPageSize(newPageSize);
                  setPage(1);
                }}
                className="bg-white"
              />
            ) : (
              <div className="flex-1 min-h-0 overflow-y-auto flex flex-col justify-between pr-1 pb-4">
                {variants.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-20 text-center bg-white rounded-2xl border border-neutral-200">
                    <Package className="h-12 w-12 text-neutral-300 mb-3" />
                    <h3 className="text-base font-bold text-neutral-800">
                      No Items found
                    </h3>
                    <p className="text-xs text-neutral-400 mt-1 max-w-sm">
                      {hasActiveFilters
                        ? "Try clearing filters or search query to find Items."
                        : "Start by adding your first product Item."}
                    </p>
                    <CanAct action="CREATE">
                      <Button
                        onClick={() => {
                          setCreateStep(1);
                          setCreatedVariant(null);
                          setIsCreateOpen(true);
                        }}
                        className="mt-5 rounded-xl bg-theme-primary hover:bg-theme-primary-hover px-4 text-xs font-semibold text-white transition-colors"
                      >
                        <Plus className="mr-1.5 h-3.5 w-3.5" />
                        Add Variant
                      </Button>
                    </CanAct>
                  </div>
                ) : (
                  <div>
                    {/* Variants Card Grid in Storefront Format */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
                      {variants.map((variant) => (
                        <VariantCard
                          key={variant.id}
                          variant={variant}
                          onEdit={(v) => {
                            setSelectedVariant(v);
                            setEditTab("details");
                            setIsEditOpen(true);
                          }}
                          onManageImages={(v) => {
                            setSelectedVariant(v);
                            setEditTab("images");
                            setIsEditOpen(true);
                          }}
                          onDelete={(v) =>
                            setDeleteTarget({
                              productUuid: v.productId,
                              variantUuid: v.id,
                            })
                          }
                          onPreview={(v) => setPreviewVariant(v)}
                          onToggleStatus={handleToggleStatus}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {/* Card View Pagination Footer */}
                {totalItems > 0 && (
                  <div className="mt-8 flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 bg-white border border-neutral-200 rounded-xl shadow-2xs">
                    <div className="flex flex-wrap items-center gap-3 sm:gap-6 text-xs sm:text-sm text-[var(--color-neutral-500)]">
                      <p>
                        Showing {startEntry}–{endEntry} of {totalItems} Items
                      </p>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-[var(--color-neutral-600)]">
                          Cards per page:
                        </span>
                        <div className="w-20">
                          <Select
                            size="sm"
                            value={String(pageSize)}
                            onValueChange={(val) => {
                              setPageSize(Number(val));
                              setPage(1);
                            }}
                            searchable={false}
                            portal={true}
                            options={[8, 12, 16, 24, 32, 48].map((opt) => ({
                              value: String(opt),
                              label: String(opt),
                            }))}
                            aria-label="Cards per page"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-auto">
                      <button
                        onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                        disabled={page <= 1}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--color-neutral-300)] bg-white text-[var(--color-neutral-700)] transition-colors hover:bg-[var(--color-neutral-50)] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                        aria-label="Previous page"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <span className="text-sm font-semibold text-[var(--color-neutral-800)] px-1.5">
                        {page} / {totalPages}
                      </span>
                      <button
                        onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
                        disabled={page >= totalPages}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--color-neutral-300)] bg-white text-[var(--color-neutral-700)] transition-colors hover:bg-[var(--color-neutral-50)] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                        aria-label="Next page"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </AdminContent>

      {/* IMPORT VARIANTS MODAL */}
      <ExcelImportDialog
        open={isImportOpen}
        onClose={() => {
          setIsImportOpen(false);
          setSelectedImportProductId("");
        }}
        title="Variants"
        sampleFileName={
          selectedImportProduct ? `variants-${selectedImportProduct.slug}` : "variants"
        }
        resetKey={selectedImportProductId}
        sampleLoading={
          isLoadingImportProducts ||
          isLoadingImportStyles ||
          (Boolean(selectedImportProductId) && isLoadingImportProductAttributes)
        }
        sampleDisabled={
          !selectedImportProduct ||
          isLoadingImportStyles ||
          selectedProductStyles.length === 0
        }
        uploadDisabled={
          !selectedImportProduct ||
          isLoadingImportProductAttributes ||
          selectedProductStyles.length === 0
        }
        beforeStepOne={
          <div className="space-y-2 rounded-xl border border-[var(--color-neutral-200)] bg-[var(--color-neutral-50)]/60 p-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-sm">
                <p className="font-medium text-[var(--color-neutral-900)]">
                  Select Product <span className="text-[var(--color-error-600)]">*</span>
                </p>
                <p className="text-xs text-[var(--color-neutral-600)]">
                  The Style dropdown and Attribute columns in the Excel will match only this product.
                </p>
              </div>
              <div className="w-full sm:w-72">
                <Select
                  value={selectedImportProductId}
                  onValueChange={(val) => setSelectedImportProductId(val)}
                  placeholder={isLoadingImportProducts ? "Loading products…" : "Select product"}
                  options={sortedImportProducts.map((p) => ({
                    value: p.id,
                    label: p.name,
                  }))}
                  searchable
                  expandContainer
                />
              </div>
            </div>
            {selectedImportProduct && !isLoadingImportStyles && selectedProductStyles.length === 0 && (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                No active Styles found for &ldquo;{selectedImportProduct.name}&rdquo;. Create a Style for this product first before importing variants.
              </p>
            )}
            {selectedImportProduct && !isLoadingImportProductAttributes && orderedImportAttributes.length === 0 && (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                No attributes are configured on &ldquo;{selectedImportProduct.name}&rdquo;. Configure its attributes (e.g. Color, Size) under Products first if needed.
              </p>
            )}
          </div>
        }
        columns={variantImportColumns}
        hint="Product Name, Style, and attribute values must already exist (pick from the Excel cell dropdowns). Product Code and Style Code auto-fill automatically and are locked from editing. Each row creates one SKU — use the same Item Code across rows that add multiple sizes to the same Color."
        imageNotice="Variant images cannot be sent in an Excel file. Open the Style or Variant afterwards to upload photos per color."
        prepare={(row) => {
          const eq = (a: string, b: unknown) =>
            a.trim().toLowerCase() === String(b ?? "").trim().toLowerCase();

          if (!selectedImportProduct) {
            return { error: "Select a Product above before importing" };
          }

          const productRaw = String(row.product ?? "").trim();
          if (!productRaw) return { error: "Product Name is required" };
          const matchedProduct = importProducts.find((p) => eq(p.name, productRaw));
          if (!matchedProduct) return { error: `Product "${productRaw}" not found` };
          if (matchedProduct.id !== selectedImportProduct.id) {
            return {
              error: `Row product is "${matchedProduct.name}", but "${selectedImportProduct.name}" is selected above`,
            };
          }

          const productCodeRaw = String(row.productCode ?? "").trim();
          if (productCodeRaw && !eq(matchedProduct.slug, productCodeRaw)) {
            return {
              error: `Product Code "${productCodeRaw}" does not match "${matchedProduct.name}" (${matchedProduct.slug})`,
            };
          }

          const styleRaw = String(row.style ?? "").trim();
          if (!styleRaw) return { error: "Style is required" };
          const matchedStyle = importStyles.find(
            (s) =>
              s.productId === matchedProduct.id &&
              (eq(s.name, styleRaw) || eq(s.slug, styleRaw))
          );
          if (!matchedStyle) {
            const elsewhere = importStyles.find(
              (s) => eq(s.name, styleRaw) || eq(s.slug, styleRaw)
            );
            if (elsewhere) {
              return {
                error: `Style "${styleRaw}" belongs to "${elsewhere.productName}", not "${matchedProduct.name}"`,
              };
            }
            return { error: `Style "${styleRaw}" not found under "${matchedProduct.name}"` };
          }

          const styleCodeRaw = String(row.styleCode ?? "").trim();
          if (styleCodeRaw) {
            const matchesStyleCode = selectedProductStyles.some(
              (s) => eq(s.name, styleRaw) && eq(s.slug, styleCodeRaw)
            );
            if (!matchesStyleCode && !eq(matchedStyle.slug, styleCodeRaw)) {
              return {
                error: `Style Code "${styleCodeRaw}" does not match "${matchedStyle.name}" (${matchedStyle.slug})`,
              };
            }
          }

          const selectedAttributes: Array<{ attributeId: string; valueName: string }> = [];
          for (const attr of orderedImportAttributes) {
            const cellRaw = row[`attr_${attr.id}`];
            const valText = cellRaw === undefined || cellRaw === null ? "" : String(cellRaw).trim();
            const activeVals = attr.values.filter((v) => v.isActive !== false);
            const isRequired =
              attr.isRequired || (attr.variationLevel === "SKU" && activeVals.length > 0);
            if (!valText) {
              if (isRequired) {
                return { error: `${attr.name} is required for "${matchedProduct.name}"` };
              }
              continue;
            }
            if (valText.includes(",")) {
              return {
                error: `Select a single value for ${attr.name} per row (each row maps to one SKU)`,
              };
            }
            const matchedVal = activeVals.find((v) => eq(v.value, valText));
            if (!matchedVal) {
              return { error: `"${valText}" not found in ${attr.name}` };
            }
            selectedAttributes.push({
              attributeId: attr.id,
              valueName: matchedVal.value,
            });
          }

          const rawSlug = String(row.slug ?? "").trim();
          if (!rawSlug) return { error: "Item Code is required" };
          const slug = rawSlug.toUpperCase().replace(/\s+/g, "_");
          if (slug.length > 255) {
            return { error: "Item Code cannot exceed 255 characters" };
          }

          const isFeaturedRes = parseVariantImportBool(row.isFeatured, "Featured Item", false);
          if ("error" in isFeaturedRes) return isFeaturedRes;

          const sku = String(row.sku ?? "").trim();
          if (!sku) return { error: "SKU is required" };
          if (sku.length > 100) {
            return { error: "SKU cannot exceed 100 characters" };
          }

          let defaultPrice: number | undefined;
          if (row.defaultPrice !== undefined && String(row.defaultPrice).trim() !== "") {
            const num = Number(row.defaultPrice);
            if (!Number.isFinite(num) || num < 0) {
              return { error: "Price must be a valid number >= 0" };
            }
            defaultPrice = num;
          }

          let initialStock = 0;
          if (row.initialStock !== undefined && String(row.initialStock).trim() !== "") {
            const num = Number(row.initialStock);
            if (!Number.isFinite(num) || !Number.isInteger(num) || num < 0) {
              return { error: "Stock must be a non-negative whole number" };
            }
            initialStock = num;
          }

          const activateRes = parseVariantImportBool(row.activate, "Active", true);
          if ("error" in activateRes) return activateRes;

          return {
            styleUuid: matchedStyle.id,
            attributes: selectedAttributes,
            slug,
            isFeatured: isFeaturedRes.value,
            sku,
            ...(defaultPrice !== undefined ? { defaultPrice } : {}),
            initialStock,
            activate: activateRes.value,
          };
        }}
        schema={importVariantRowSchema}
        createRow={(payload) => importMutation.mutateAsync(payload as never)}
        onImported={() => {
          void syncAfterMutation();
        }}
      />

      {/* CREATE MODAL WITH STEPPER & STOREFRONT CARD PREVIEW */}
      <FormModal
        open={isCreateOpen}
        onClose={handleCloseCreateModal}
        title={
          createStep === 1
            ? "Add Variant"
            : createStep === 2
              ? `Units & Pricing: ${createdVariant?.name || "Item"}`
              : createStep === 3
                ? `Add Images: ${createdVariant?.name || "Item"}`
                : `Item Created: ${createdVariant?.name || "Item"}`
        }
        description={
          createStep === 1
            ? "Step 1 of 4: Select product, style, variation attributes, and item code"
            : createStep === 2
              ? "Step 2 of 4: Add sizes / units, SKUs, and prices for this variant"
              : createStep === 3
                ? "Step 3 of 4: Upload photos for this item"
                : "Step 4 of 4: See how this item will look to customers"
        }
        size="lg"
      >
        {/* Stepper Progress Bar */}
        <div className="mb-6 flex items-center justify-center gap-2 sm:gap-3 border-b border-[var(--color-neutral-200)] pb-4">
          <div
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${createStep === 1
              ? "bg-[var(--color-primary-500)] text-white shadow"
              : "bg-[var(--color-success-100)] text-[var(--color-success-700)]"
              }`}
          >
            {createStep > 1 ? (
              <Check className="h-3.5 w-3.5" />
            ) : (
              <span>1</span>
            )}
            <span>Item Details</span>
          </div>

          <span className="text-xs text-[var(--color-neutral-400)]">→</span>

          <div
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${createStep === 2
              ? "bg-[var(--color-primary-500)] text-white shadow"
              : createStep > 2
                ? "bg-[var(--color-success-100)] text-[var(--color-success-700)]"
                : "bg-[var(--color-neutral-100)] text-[var(--color-neutral-500)]"
              }`}
          >
            {createStep > 2 ? (
              <Check className="h-3.5 w-3.5" />
            ) : (
              <span>2</span>
            )}
            <span>Units & Pricing</span>
          </div>

          <span className="text-xs text-[var(--color-neutral-400)]">→</span>

          <div
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${createStep === 3
              ? "bg-[var(--color-primary-500)] text-white shadow"
              : createStep > 3
                ? "bg-[var(--color-success-100)] text-[var(--color-success-700)]"
                : "bg-[var(--color-neutral-100)] text-[var(--color-neutral-500)]"
              }`}
          >
            {createStep > 3 ? (
              <Check className="h-3.5 w-3.5" />
            ) : (
              <span>3</span>
            )}
            <span>Item Images</span>
          </div>

          <span className="text-xs text-[var(--color-neutral-400)]">→</span>

          <div
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${createStep === 4
              ? "bg-[var(--color-primary-500)] text-white shadow"
              : "bg-[var(--color-neutral-100)] text-[var(--color-neutral-500)]"
              }`}
          >
            <span>4</span>
            <span>Preview</span>
          </div>
        </div>

        {createStep === 1 && (
          <VariantForm
            products={productOptions}
            isLoading={createMutation.isPending}
            submitLabel="Next: Units & Pricing"
            onSubmit={async (formData) => {
              const payload = {
                variantName: formData.variantName,
                slug: formData.slug,
                priceAdjustment: formData.priceAdjustment ?? 0,
                isFeatured: formData.isFeatured,
                isActive: formData.isActive,
                attributeValueIds: formData.attributeValueIds || [],
              };

              try {
                const res = await createMutation.mutateAsync({
                  productUuid: formData.productId!,
                  styleUuid: formData.styleId || undefined,
                  data: payload,
                });

                if (res && res.data) {
                  setCreatedVariant({
                    id: res.data.id,
                    productId: res.data.productId || formData.productId!,
                    name: res.data.variantName || formData.variantName || "Variant",
                    variantData: res.data,
                  });
                  setCreateStep(2);
                }
              } catch (err: any) {
                console.error("Failed to create variant", err);
                toast.error(err?.message || "Failed to create variant");
              }
            }}
          />
        )}

        {createStep === 2 && createdVariant && (
          <div className="space-y-4">





            <VariantUnitPriceList
              productUuid={createdVariant.productId}
              variantUuid={createdVariant.id}
            />

            <div className="flex items-center justify-between pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateStep(1)}
                className="h-10 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Back
              </Button>

              <div className="flex items-center gap-2">
                {!hasCreatedPrices ? (
                  <Button
                    type="button"
                    onClick={() => setCreateStep(3)}
                    className="h-10 rounded-xl bg-neutral-100 text-neutral-800 border border-neutral-300 hover:bg-neutral-200 px-5 text-sm font-semibold cursor-pointer"
                  >
                    Skip for now (Save as Inactive)
                  </Button>
                ) : (
                  <Button
                    type="button"
                    onClick={async () => {
                      try {
                        await updateMutation.mutateAsync({
                          productUuid: createdVariant.productId,
                          variantUuid: createdVariant.id,
                          data: { isActive: true },
                        });
                      } catch (e) {
                        console.error("Failed to activate variant:", e);
                      }
                      setCreateStep(3);
                    }}
                    className="h-10 rounded-xl bg-theme-primary hover:bg-theme-primary-hover px-5 text-sm font-semibold text-white transition-colors cursor-pointer"
                  >
                    Next: Upload Images
                  </Button>
                )}
              </div>
            </div>
          </div>
        )}

        {createStep === 3 && createdVariant && (
          <VariantImageUploader
            productUuid={createdVariant.productId}
            variantUuid={createdVariant.id}
            variantName={createdVariant.name}
            isStepperMode={true}
            onBack={() => setCreateStep(2)}
            onFinish={() => setCreateStep(4)}
          />
        )}

        {createStep === 4 && createdVariant && (
          <div className="space-y-6">
            {!hasCreatedPrices ? (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-amber-900 text-xs flex items-start gap-3">
                <AlertCircle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-amber-900 text-sm">Saved as Inactive (Hidden from Customers)</p>
                  <p className="text-amber-800 mt-0.5">
                    Price details were skipped. This item is safely placed in your <strong>Inactive list</strong>. It will not be shown to customers until you add unit pricing.
                  </p>
                </div>
              </div>
            ) : (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-emerald-800 text-xs flex items-center gap-3">
                <Check className="h-5 w-5 text-emerald-600 shrink-0" />
                <div>
                  <p className="font-bold">Item Created Successfully!</p>
                  <p className="text-emerald-700 mt-0.5">
                    Here is how this Item appears to customers on the storefront:
                  </p>
                </div>
              </div>
            )}

            <div className="flex justify-center p-4 bg-neutral-50 rounded-2xl border border-neutral-200">
              <div className="w-full max-w-[300px]">
                {createdVariant.variantData && (
                  <VariantCard
                    variant={createdVariant.variantData}
                    showAdminActions={false}
                  />
                )}
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <Button
                variant="outline"
                onClick={() => {
                  if (createdVariant.variantData) {
                    setPreviewVariant(createdVariant.variantData);
                  }
                }}
                className="rounded-xl text-xs font-semibold"
              >
                <Sparkles className="mr-1.5 h-3.5 w-3.5 text-[var(--color-primary-500)]" />
                Full Customer Preview
              </Button>
              <Button
                onClick={handleCloseCreateModal}
                className="rounded-xl bg-theme-primary hover:bg-theme-primary-hover px-6 text-xs font-semibold text-white transition-colors"
              >
                Done
              </Button>
            </div>
          </div>
        )}
      </FormModal>

      {/* EDIT MODAL */}
      <FormModal
        open={isEditOpen}
        onClose={() => {
          setIsEditOpen(false);
          setSelectedVariant(null);
          void syncAfterMutation();
        }}
        title={`Update Item: ${selectedVariant?.variantName || ""}`}
        description="Update Item details or manage product images"
        size="lg"
      >
        {selectedVariant && (
          <div>
            {/* Tabs for Details vs Images */}
            <div className="flex border-b border-[var(--color-neutral-200)] mb-6">
              <button
                type="button"
                onClick={() => setEditTab("details")}
                disabled={updateMutation.isPending}
                className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${editTab === "details"
                  ? "border-[var(--color-primary-500)] text-[var(--color-primary-500)]"
                  : "border-transparent text-[var(--color-neutral-500)] hover:text-[var(--color-neutral-800)]"
                  }`}
              >
                <Package className="h-4 w-4" />
                Item Details
              </button>

              <button
                type="button"
                onClick={() => setEditTab("pricing")}
                disabled={updateMutation.isPending}
                className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${editTab === "pricing"
                  ? "border-[var(--color-primary-500)] text-[var(--color-primary-500)]"
                  : "border-transparent text-[var(--color-neutral-500)] hover:text-[var(--color-neutral-800)]"
                  }`}
              >
                <Package className="h-4 w-4" />
                Units & Pricing
              </button>

              <button
                type="button"
                onClick={() => setEditTab("images")}
                disabled={updateMutation.isPending}
                className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${editTab === "images"
                  ? "border-[var(--color-primary-500)] text-[var(--color-primary-500)]"
                  : "border-transparent text-[var(--color-neutral-500)] hover:text-[var(--color-neutral-800)]"
                  }`}
              >
                <ImageIcon className="h-4 w-4" />
                Manage Images
              </button>
            </div>

            {editTab === "details" ? (
              <VariantForm
                initialData={{
                  productId: selectedVariant.productId,
                  styleId: selectedVariant.styleId,
                  variantName: selectedVariant.variantName,
                  slug: selectedVariant.slug || "",
                  priceAdjustment: selectedVariant.priceAdjustment ?? 0,
                  isFeatured: selectedVariant.isFeatured ?? false,
                  isActive: selectedVariant.isActive ?? false,
                  attributeValueIds: (selectedVariant.attributeValues || []).map(
                    (av) => av.valueId
                  ),
                }}
                isEditing
                fixedProductId={selectedVariant.productId}
                products={productOptions}
                isLoading={updateMutation.isPending}
                submitLabel="Update Details"
                onSubmit={async (formData) => {
                  const payload = {
                    variantName: formData.variantName,
                    slug: formData.slug,
                    priceAdjustment: formData.priceAdjustment ?? 0,
                    isFeatured: formData.isFeatured,
                    isActive: formData.isActive,
                    attributeValueIds: formData.attributeValueIds || [],
                  };

                  await updateMutation.mutateAsync({
                    productUuid: selectedVariant.productId,
                    variantUuid: selectedVariant.id,
                    data: payload,
                  });

                  setIsEditOpen(false);
                  setSelectedVariant(null);
                  void syncAfterMutation();
                }}
              />
            ) : editTab === "pricing" ? (
              <VariantUnitPriceList
                productUuid={selectedVariant.productId}
                variantUuid={selectedVariant.id}
              />
            ) : (
              <VariantImageUploader
                productUuid={selectedVariant.productId}
                variantUuid={selectedVariant.id}
                variantName={selectedVariant.variantName}
                onFinish={() => {
                  void syncAfterMutation();
                }}
              />
            )}
          </div>
        )}
      </FormModal>

      {/* CUSTOMER PREVIEW MODAL */}
      <VariantCustomerPreviewModal
        variant={previewVariant}
        isOpen={!!previewVariant}
        onClose={() => setPreviewVariant(null)}
      />

      {/* DELETE DIALOG */}
      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) {
            try {
              await deleteMutation.mutateAsync(deleteTarget);
              toast.success("Item deleted", "The item was removed successfully.");
              setDeleteTarget(null);
              await syncAfterMutation(true);
            } catch (err: any) {
              toast.error("Failed to delete item", err?.message || "Please try again.");
            }
          }
        }}
        title="Delete Product Item"
        description="Are you sure you want to delete this product Item? This action cannot be undone."
        confirmText="Delete"
        variant="destructive"
        isLoading={deleteMutation.isPending}
      />
    </div>
  );
}

