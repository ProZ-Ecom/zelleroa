"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { Plus, Pencil, Trash2, Eye, Upload } from "lucide-react";
import type { ColumnDef } from "@tanstack/react-table";
import { DataTable } from "@/components/admin/data-table/DataTable";
import { AdminPageHeader, AdminContent } from "@/components/admin/AdminPageHeader";
import { AdminTableSkeleton } from "@/components/admin/AdminTableSkeleton";
import { ErrorState } from "@/components/ui/error-state";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { FormModal } from "@/components/common/FormModal";
import { ExcelImportDialog } from "@/components/common/ExcelImportDialog";
import { SearchInput } from "@/components/ui/search-input";
import { ClearFiltersButton } from "@/components/common/clear-filters-button";
import { ExportButton } from "@/components/common/export-button";
import { exportDataToCsv } from "@/lib/export-csv";
import { formatDate } from "@/lib/utils";
import { useCategories } from "@/features/categories/hooks";
import { useAdminProducts } from "@/features/products/hooks";
import { getAdminProducts } from "@/features/products/api/get-products";
import { useBrands } from "@/features/brands/hooks";
import { getBrands } from "@/features/brands/api/get-brands";
import {
  useStyleList,
  useCreateStyle,
  useUpdateStyle,
  useDeleteStyle,
} from "@/features/styles/hooks";
import { StyleForm, type StyleFormValues } from "@/features/styles/components";
import { createAdminStyleSchema } from "@/features/styles/validations/admin-style.schema";
import type { AdminStyleResponse } from "@/features/styles/types";
import { toast } from "@/components/ui/Toast";
import { cn } from "@/lib/utils";
import { CanAct } from "@/features/access";

const styleImportSchema = createAdminStyleSchema.extend({
  productUuid: z.string({ message: "Product is required" }).uuid("Invalid product"),
  basePrice: z
    .number({ message: "Price is required and cannot be negative" })
    .finite("Price is required and cannot be negative")
    .min(0, "Price is required and cannot be negative"),
});

function toStyleSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 220);
}

function parseImportBoolean(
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

export default function AdminStylesPage() {
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [productFilter, setProductFilter] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [addProductUuid, setAddProductUuid] = useState("");
  const [isProductSelectOpen, setIsProductSelectOpen] = useState(false);
  const [editingStyle, setEditingStyle] = useState<AdminStyleResponse | null>(null);
  const [deletingStyle, setDeletingStyle] = useState<AdminStyleResponse | null>(null);

  const { data, isLoading, error, refetch } = useStyleList({
    page,
    pageSize,
    search: search || undefined,
    categoryId: categoryFilter || undefined,
    productId: productFilter || undefined,
  });

  const { data: categoriesData } = useCategories({ pageSize: 100 });
  const { data: productsData } = useAdminProducts({ pageSize: 100 }); // API max is 100
  const { data: filterProductsData } = useAdminProducts({
    pageSize: 100,
    ...(categoryFilter ? { categoryId: categoryFilter } : {}),
  });
  const { data: brandsData } = useBrands({ limit: 100 });

  // Fetch all pages of active Products & Brands while the Import modal is open so Excel dropdowns include every record
  const { data: allProductsForImport, isLoading: isLoadingImportProducts } = useQuery({
    queryKey: ["admin", "products", "all-for-style-import"],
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

  const { data: allBrandsForImport, isLoading: isLoadingImportBrands } = useQuery({
    queryKey: ["admin", "brands", "all-for-style-import"],
    enabled: isImportOpen,
    staleTime: 60 * 1000,
    queryFn: async () => {
      const first = await getBrands({ page: 1, limit: 100 });
      const list = [...(first.data ?? [])];
      const totalPages = first.meta?.totalPages ?? 1;
      for (let p = 2; p <= totalPages; p++) {
        const res = await getBrands({ page: p, limit: 100 });
        list.push(...(res.data ?? []));
      }
      return list;
    },
  });

  const createStyleMutation = useCreateStyle();
  const updateStyleMutation = useUpdateStyle();
  const deleteStyleMutation = useDeleteStyle();

  const styles = data?.data ?? [];
  const categories = categoriesData?.data ?? [];
  const importProducts = useMemo(
    () => (allProductsForImport ?? productsData?.data ?? []).filter((p) => p.isActive !== false),
    [allProductsForImport, productsData?.data]
  );
  const importBrands = useMemo(
    () => (allBrandsForImport ?? brandsData?.data ?? []).filter((b) => b.isActive !== false),
    [allBrandsForImport, brandsData?.data]
  );
  const sortedImportProducts = useMemo(
    () => [...importProducts].sort((a, b) => a.name.localeCompare(b.name)),
    [importProducts]
  );
  const importProductNames = useMemo(
    () => sortedImportProducts.map((p) => p.name),
    [sortedImportProducts]
  );
  const productLookupEntries = useMemo(
    () => sortedImportProducts.map((p) => ({ key: p.name, value: p.slug })),
    [sortedImportProducts]
  );
  const importBrandNames = useMemo(
    () => [...importBrands].sort((a, b) => a.name.localeCompare(b.name)).map((b) => b.name),
    [importBrands]
  );

  const categoryOptions = useMemo(
    () => [
      { value: "", label: "All Categories" },
      ...categories
        .filter((c: { parentId?: string | number | null }) => !c.parentId)
        .map((c: { uuid?: string; id?: string | number; name: string }) => ({
          value: String(c.uuid || c.id),
          label: c.name,
        })),
    ],
    [categories]
  );

  const productOptions = useMemo(
    () => (productsData?.data ?? []).map((p) => ({ value: p.id, label: p.name })),
    [productsData?.data]
  );

  const filterProducts = useMemo(() => {
    const allProducts = productsData?.data ?? [];
    if (!categoryFilter) return allProducts;
    const fromCategoryQuery = (filterProductsData?.data ?? []).filter(
      (p) => p.categoryId === categoryFilter
    );
    if (fromCategoryQuery.length > 0) return fromCategoryQuery;
    return allProducts.filter((p) => p.categoryId === categoryFilter);
  }, [categoryFilter, filterProductsData?.data, productsData?.data]);

  const productFilterOptions = useMemo(
    () => [
      { value: "", label: "All Products" },
      ...filterProducts.map((p) => ({ value: p.id, label: p.name })),
    ],
    [filterProducts]
  );

  const hasActiveFilters = Boolean(search.trim()) || Boolean(categoryFilter) || Boolean(productFilter);

  const handleClearFilters = () => {
    setSearch("");
    setCategoryFilter("");
    setProductFilter("");
    setPage(1);
  };

  const columns: ColumnDef<AdminStyleResponse>[] = [
    {
      accessorKey: "name",
      header: "Model Name",
      cell: ({ row }) => (
        <Link href={`/admin/dashboard/styles/${row.original.id}`} className="group block cursor-pointer">
          <p className="font-semibold text-secondary-600 underline-offset-2 group-hover:underline transition-colors">
            {row.original.name}
          </p>
          <p className="text-xs text-[var(--color-neutral-500)] mt-0.5">{row.original.slug}</p>
        </Link>
      ),
    },
    {
      accessorKey: "productName",
      header: "Product",
      cell: ({ row }) => <span className="text-[var(--color-neutral-700)]">{row.original.productName || "—"}</span>,
    },
    {
      accessorKey: "brandName",
      header: "Brand",
      cell: ({ row }) => <span className="text-[var(--color-neutral-700)]">{row.original.brandName || "—"}</span>,
    },
    {
      accessorKey: "categoryName",
      header: "Category",
      cell: ({ row }) => <span className="text-[var(--color-neutral-700)]">{row.original.categoryName || "—"}</span>,
    },
    {
      accessorKey: "variantCount",
      header: "Variants",
      cell: ({ row }) => <span className="text-[var(--color-neutral-700)]">{row.original.variantCount ?? 0}</span>,
    },
    {
      accessorKey: "colors",
      header: "Color",
      cell: ({ row }) => {
        const colors = (row.original.colors ?? []).filter(Boolean);
        if (!colors.length) {
          return <span className="text-[var(--color-neutral-400)]">—</span>;
        }
        if (colors.length <= 2) {
          return (
            <span className="text-[var(--color-neutral-700)] text-sm">
              {colors.join(", ")}
            </span>
          );
        }
        const visibleColors = colors.slice(0, 2);
        const remainingCount = colors.length - 2;
        return (
          <span className="text-[var(--color-neutral-700)] text-sm inline-flex items-center flex-wrap gap-1" title={colors.join(", ")}>
            <span>{visibleColors.join(", ")}</span>
            <span className="text-xs font-semibold text-secondary-600 bg-secondary-50 px-1.5 py-0.5 rounded border border-secondary-200/60 whitespace-nowrap cursor-help">
              (+{remainingCount} more)
            </span>
          </span>
        );
      },
    },
    {
      accessorKey: "totalStock",
      header: "Total Stock",
      cell: ({ row }) => (
        <span
          className={`font-semibold text-sm ${(row.original.totalStock ?? 0) > 0
            ? "text-emerald-700"
            : "text-neutral-500"
            }`}
        >
          {row.original.totalStock ?? 0}
        </span>
      ),
    },
    {
      accessorKey: "isActive",
      header: "Status",
      cell: ({ row }) => (
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${row.original.isActive
            ? "bg-emerald-50 text-emerald-700"
            : "bg-neutral-100 text-neutral-500"
            }`}
        >
          {row.original.isActive ? "Active" : "Inactive"}
        </span>
      ),
    },
    {
      accessorKey: "createdAt",
      header: "Created Date",
      cell: ({ row }) => (
        <span className="text-[var(--color-neutral-700)]">
          {formatDate(row.original.createdAt)}
        </span>
      ),
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => (
        <div className="flex items-center justify-center gap-1.5">
          <Link href={`/admin/dashboard/styles/${row.original.id}`}>
            <Button variant="ghost" size="icon" title="View Style">
              <Eye className="h-4 w-4 text-[var(--color-neutral-500)]" />
            </Button>
          </Link>
          <CanAct action="UPDATE">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setEditingStyle(row.original)}
              title="Edit Style"
            >
              <Pencil className="h-4 w-4 text-[var(--color-neutral-500)]" />
            </Button>
          </CanAct>
          <CanAct action="DELETE">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setDeletingStyle(row.original)}
              title="Delete Style"
            >
              <Trash2 className="h-4 w-4 text-[var(--color-error-600)]" />
            </Button>
          </CanAct>
        </div>
      ),
    },
  ];

  // Check permission 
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
            title="Style Management"
            description="Manage styles under products."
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
                You don&apos;t have permission to view styles. Please contact your administrator.
              </p>
            </div>
          </AdminContent>
        </div>
      );
    }

    return (
      <ErrorState
        message={(error as any)?.message || "Failed to load styles"}
        onRetry={() => refetch()}
      />
    );
  }

  if (isLoading && !data) {
    return <AdminTableSkeleton />;
  }

  return (
    <div className="flex flex-1 min-h-0 flex-col">
      <AdminPageHeader
        title="Models (Styles)"
        description="Manage models and styles under products."
      />

      <AdminContent className="flex-1 min-h-0">
        <div className="flex h-full flex-col bg-[var(--color-background)] py-1 rounded-2xl">
          <div className="flex-shrink-0 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
              <SearchInput
                placeholder="Search models..."
                value={search}
                onSearch={(val) => {
                  setSearch(val);
                  setPage(1);
                }}
                className="w-full max-w-md"
              />

              <div className="w-full sm:w-56">
                <Select
                  value={categoryFilter}
                  onChange={(e) => {
                    setCategoryFilter(e.target.value);
                    setProductFilter("");
                    setPage(1);
                  }}
                  options={categoryOptions}
                  placeholder="All Categories"
                  className="h-11 rounded-xl"
                />
              </div>

              <div className="w-full sm:w-56">
                <Select
                  value={productFilter}
                  onChange={(e) => {
                    setProductFilter(e.target.value);
                    setPage(1);
                  }}
                  options={productFilterOptions}
                  placeholder="All Products"
                  className="h-11 rounded-xl"
                />
              </div>

              {hasActiveFilters && <ClearFiltersButton onClick={handleClearFilters} />}
            </div>

            <div className="flex items-center gap-2">
              <ExportButton
                onClick={() =>
                  exportDataToCsv(
                    styles,
                    "styles",
                    [
                      { header: "Style Name", accessor: (row) => row.name },
                      { header: "Style Code", accessor: (row) => row.slug },
                      { header: "SKU", accessor: (row) => row.sku || "—" },
                      { header: "Product", accessor: (row) => row.productName || "—" },
                      { header: "Brand", accessor: (row) => row.brandName || "—" },
                      { header: "Category", accessor: (row) => row.categoryName || "—" },
                      {
                        header: "Color",
                        accessor: (row) => (row.colors && row.colors.length > 0 ? row.colors.join(", ") : "—"),
                      },
                      { header: "Total Stock", accessor: (row) => row.totalStock ?? 0 },
                      { header: "Variants Count", accessor: (row) => row.variantCount ?? 0 },
                      { header: "Base Price (₹)", accessor: (row) => row.basePrice ?? 0 },
                      { header: "Status", accessor: (row) => (row.isActive ? "Active" : "Inactive") },
                      {
                        header: "Created Date",
                        accessor: (row) =>
                          formatDate(row.createdAt),
                      },
                    ]
                  )
                }
                disabled={!styles.length}
              />

              <CanAct action="CREATE">
                <Button
                  variant="outline"
                  onClick={() => setIsImportOpen(true)}
                  className="h-11 rounded-xl px-5 text-sm font-semibold"
                >
                  <Upload className="mr-2 h-4 w-4" />
                  Import
                </Button>

                <Button
                  onClick={() => setIsAddOpen(true)}
                  className="h-11 rounded-xl bg-stone-900 hover:bg-stone-800 text-[#D4AF37] border border-[#D4AF37]/30 shadow-xs px-5 text-sm font-semibold transition-colors"
                >
                  <Plus className="mr-2 h-4 w-4 text-[#D4AF37]" />
                  Add Style
                </Button>
              </CanAct>
            </div>
          </div>

          <div className="mt-6 flex-1 min-h-0 flex flex-col">
            <DataTable
              columns={columns}
              data={styles}
              pageSize={pageSize}
              pageSizeOptions={[10, 20, 30, 50]}
              page={data?.meta?.page ?? page}
              totalPages={data?.meta?.totalPages ?? Math.max(1, Math.ceil((data?.meta?.total ?? styles.length) / pageSize))}
              totalItems={data?.meta?.total ?? styles.length}
              onPageChange={setPage}
              onPageSizeChange={(newSize) => {
                setPageSize(newSize);
                setPage(1);
              }}
              className="bg-white"
            />
          </div>
        </div>
      </AdminContent>

      {/* IMPORT STYLES MODAL */}
      <ExcelImportDialog
        open={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        title="Styles"
        sampleFileName="styles"
        sampleLoading={isLoadingImportProducts || isLoadingImportBrands}
        columns={[
          {
            key: "product",
            header: "Product Name",
            required: true,
            info: "Select an existing Product from the dropdown.",
            options: importProductNames,
            samples: [
              sortedImportProducts[0]?.name ?? "Shirts",
              sortedImportProducts[1]?.name ?? sortedImportProducts[0]?.name ?? "Jeans",
            ],
          },
          {
            key: "productCode",
            header: "Product Code",
            readOnlyLookup: {
              sourceKey: "product",
              entries: productLookupEntries,
            },
            info: "Auto-filled from Product Name (read-only; cannot edit or select manually).",
            samples: [
              sortedImportProducts[0]?.slug ?? "",
              sortedImportProducts[1]?.slug ?? sortedImportProducts[0]?.slug ?? "",
            ],
          },
          {
            key: "name",
            header: "Style Name",
            required: true,
            info: "Style / model name (max 200 characters).",
            samples: ["Classic Formal Shirt", "Slim Fit Stretch Jeans"],
          },
          {
            key: "basePrice",
            header: "Price (₹)",
            required: true,
            type: "number",
            info: "Required base price (0 or more).",
            samples: [1299, 1799],
          },
          {
            key: "slug",
            header: "Style Code",
            required: true,
            info: "Required unique code (lowercase letters, numbers, and hyphens).",
            samples: ["classic-formal-shirt", "slim-fit-stretch-jeans"],
          },
          {
            key: "sku",
            header: "Style SKU",
            info: "Optional SKU (max 100 characters, must be unique if set).",
            samples: ["STY-SHIRT-01", "STY-JEANS-01"],
          },
          {
            key: "brand",
            header: "Brand Name",
            required: true,
            info: "Select an existing active Brand from the dropdown.",
            options: importBrandNames,
            samples: [
              importBrandNames[0] ?? "Zellora",
              importBrandNames[1] ?? importBrandNames[0] ?? "Zellora",
            ],
          },
          {
            key: "shortDescription",
            header: "Short Description",
            info: "Optional short summary (max 500 characters).",
            samples: ["Crisp woven formal shirt", "Comfort stretch denim"],
          },
          {
            key: "description",
            header: "Description",
            info: "Optional detailed description.",
            samples: ["100% combed cotton tailored fit", "Mid-rise 5-pocket denim"],
          },
          {
            key: "isFeatured",
            header: "Featured",
            info: "Yes or No (defaults to No).",
            options: ["Yes", "No"],
            samples: ["No", "Yes"],
          },
          {
            key: "isDefault",
            header: "Default",
            info: "Yes or No (defaults to No).",
            options: ["Yes", "No"],
            samples: ["No", "No"],
          },
          {
            key: "isNewArrival",
            header: "New Arrival",
            info: "Yes or No (defaults to No).",
            options: ["Yes", "No"],
            samples: ["No", "Yes"],
          },
          {
            key: "newArrivalUntil",
            header: "New Arrival Until",
            info: "Optional YYYY-MM-DD end date when New Arrival is Yes.",
            samples: ["", "2026-12-31"],
          },
          {
            key: "isActive",
            header: "Active",
            info: "Yes or No (defaults to Yes).",
            options: ["Yes", "No"],
            samples: ["Yes", "Yes"],
          },
        ]}
        hint="Product Name and Brand Name must already exist (pick from the Excel cell dropdowns). Product Code fills automatically from Product Name (read-only). Style Code is required and must be unique."
        imageNotice="Style images and color/size variants cannot be sent in an Excel file. After importing, open each Style to upload its images and generate colors/sizes."
        prepare={(row) => {
          const findByName = <T,>(list: T[], getName: (item: T) => string, raw: unknown) =>
            list.find(
              (item) => getName(item).trim().toLowerCase() === String(raw ?? "").trim().toLowerCase()
            );

          const productNameRaw = String(row.product ?? "").trim();
          if (!productNameRaw) return { error: "Product Name is required" };
          const matchedProduct = findByName(importProducts, (p) => p.name, productNameRaw);
          if (!matchedProduct) return { error: `Product "${productNameRaw}" not found` };

          const productCodeRaw = String(row.productCode ?? "").trim();
          if (
            productCodeRaw &&
            productCodeRaw.toLowerCase() !== matchedProduct.slug.trim().toLowerCase()
          ) {
            return {
              error: `Product Code "${productCodeRaw}" does not match "${matchedProduct.name}" (${matchedProduct.slug})`,
            };
          }

          const brandNameRaw = String(row.brand ?? "").trim();
          if (!brandNameRaw) return { error: "Brand Name is required" };
          const matchedBrand = findByName(importBrands, (b) => b.name, brandNameRaw);
          if (!matchedBrand) return { error: `Brand "${brandNameRaw}" not found` };
          const brandId = matchedBrand.uuid || String(matchedBrand.id);

          const isFeaturedRes = parseImportBoolean(row.isFeatured, "Featured", false);
          if ("error" in isFeaturedRes) return isFeaturedRes;
          const isDefaultRes = parseImportBoolean(row.isDefault, "Default", false);
          if ("error" in isDefaultRes) return isDefaultRes;
          const isNewArrivalRes = parseImportBoolean(row.isNewArrival, "New Arrival", false);
          if ("error" in isNewArrivalRes) return isNewArrivalRes;
          const isActiveRes = parseImportBoolean(row.isActive, "Active", true);
          if ("error" in isActiveRes) return isActiveRes;

          const name = String(row.name ?? "").trim();
          const rawSlug = String(row.slug ?? "").trim();
          if (!rawSlug) return { error: "Style Code is required" };
          const slug = toStyleSlug(rawSlug);
          if (!slug) return { error: "Style Code must contain letters or numbers" };
          const newArrivalUntil = isNewArrivalRes.value
            ? (row.newArrivalUntil !== undefined && String(row.newArrivalUntil).trim() !== ""
                ? String(row.newArrivalUntil).trim()
                : null)
            : null;

          return {
            productUuid: matchedProduct.id,
            brandId,
            name,
            slug,
            sku: row.sku !== undefined && String(row.sku).trim() !== "" ? String(row.sku).trim() : null,
            shortDescription:
              row.shortDescription !== undefined && String(row.shortDescription).trim() !== ""
                ? String(row.shortDescription).trim()
                : null,
            description:
              row.description !== undefined && String(row.description).trim() !== ""
                ? String(row.description).trim()
                : null,
            basePrice: row.basePrice,
            isFeatured: isFeaturedRes.value,
            isNewArrival: isNewArrivalRes.value,
            newArrivalUntil,
            isDefault: isDefaultRes.value,
            isActive: isActiveRes.value,
            outOfStock: false,
          };
        }}
        schema={styleImportSchema}
        createRow={async (payload) => {
          const { productUuid, ...styleData } = payload;
          return createStyleMutation.mutateAsync({
            productUuid: String(productUuid),
            data: styleData,
          });
        }}
        onImported={() => {
          refetch();
        }}
      />

      {/* ADD STYLE MODAL */}
      <FormModal
        open={isAddOpen}
        onClose={() => {
          setIsAddOpen(false);
          setAddProductUuid("");
          setIsProductSelectOpen(false);
        }}
        title="Add Style"
        description="Create a new Style under a Product"
        size="lg"
        className={cn(
          "transition-all duration-300 ease-out",
          isProductSelectOpen && !addProductUuid && "min-h-[480px]"
        )}
        bodyClassName={cn(
          "transition-all duration-300 ease-out",
          isProductSelectOpen && !addProductUuid && "min-h-[380px] overflow-visible"
        )}
      >
        <div
          className={cn(
            "space-y-4 transition-all duration-300",
            isProductSelectOpen && !addProductUuid && "min-h-[340px]"
          )}
        >
          <div>
            <label className="block text-xs font-semibold text-[var(--color-neutral-800)] mb-1.5">
              Product <span className="text-red-500">*</span>
            </label>
            <Select
              value={addProductUuid}
              onValueChange={(val) => {
                setAddProductUuid(val);
                setIsProductSelectOpen(false);
              }}
              onOpenChange={setIsProductSelectOpen}
              options={productOptions}
              placeholder="Select a product"
            />
          </div>

          {addProductUuid && (
            <StyleForm
              isLoading={createStyleMutation.isPending}
              submitLabel="Create Style"
              onSubmit={async (formData: StyleFormValues) => {
                try {
                  await createStyleMutation.mutateAsync({
                    productUuid: addProductUuid,
                    data: {
                      brandId: formData.brandId,
                      name: formData.name,
                      slug: formData.slug,
                      sku: formData.sku || null,
                      shortDescription: formData.shortDescription || null,
                      description: formData.description || null,
                      basePrice: formData.basePrice ?? 0,
                      isFeatured: formData.isFeatured,
                      isNewArrival: formData.isNewArrival ?? false,
                      newArrivalUntil: formData.isNewArrival ? formData.newArrivalUntil || null : null,
                      isDefault: formData.isDefault ?? false,
                      isActive: formData.isActive,
                      outOfStock: formData.outOfStock ?? false,
                    },
                  });
                  setIsAddOpen(false);
                  setAddProductUuid("");
                  toast.success("Style created", `"${formData.name}" was added.`);
                  refetch();
                } catch (err: any) {
                  toast.error("Failed to create style", err?.message || "Please try again.");
                }
              }}
            />
          )}
        </div>
      </FormModal>

      {/* EDIT STYLE MODAL */}
      <FormModal
        open={Boolean(editingStyle)}
        onClose={() => setEditingStyle(null)}
        title="Edit Style"
        description={`Update information for ${editingStyle?.name || ""}`}
        size="lg"
      >
        {editingStyle && (
          <StyleForm
            isEditing
            initialData={{
              brandId: editingStyle.brandId || "",
              name: editingStyle.name,
              slug: editingStyle.slug,
              sku: editingStyle.sku || "",
              shortDescription: editingStyle.shortDescription || "",
              description: editingStyle.description || "",
              basePrice: editingStyle.basePrice ?? 0,
              isFeatured: editingStyle.isFeatured,
              isNewArrival: editingStyle.isNewArrival,
              newArrivalUntil: editingStyle.newArrivalUntil ?? "",
              isDefault: editingStyle.isDefault,
              isActive: editingStyle.isActive,
              outOfStock: editingStyle.outOfStock ?? false,
            }}
            isLoading={updateStyleMutation.isPending}
            submitLabel="Save Changes"
            onSubmit={async (formData: StyleFormValues) => {
              if (!editingStyle) return;
              try {
                await updateStyleMutation.mutateAsync({
                  productUuid: editingStyle.productId,
                  styleUuid: editingStyle.id,
                  data: {
                    brandId: formData.brandId,
                    name: formData.name,
                    slug: formData.slug,
                    sku: formData.sku || null,
                    shortDescription: formData.shortDescription || null,
                    description: formData.description || null,
                    basePrice: formData.basePrice ?? 0,
                    isFeatured: formData.isFeatured,
                    isNewArrival: formData.isNewArrival ?? false,
                    newArrivalUntil: formData.isNewArrival ? formData.newArrivalUntil || null : null,
                    isDefault: formData.isDefault ?? false,
                    isActive: formData.isActive,
                    outOfStock: formData.outOfStock ?? editingStyle.outOfStock ?? false,
                  },
                });
                setEditingStyle(null);
                toast.success("Style updated", `"${formData.name}" was saved.`);
                refetch();
              } catch (err: any) {
                toast.error("Failed to update style", err?.message || "Please try again.");
              }
            }}
          />
        )}
      </FormModal>

      {/* DELETE DIALOG */}
      <ConfirmDialog
        open={!!deletingStyle}
        onClose={() => setDeletingStyle(null)}
        onConfirm={async () => {
          if (!deletingStyle) return;
          const target = deletingStyle;
          setDeletingStyle(null);
          try {
            await deleteStyleMutation.mutateAsync({
              productUuid: target.productId,
              styleUuid: target.id,
            });
            toast.success("Style deleted", `"${target.name}" was removed.`);
            refetch();
          } catch (err: any) {
            toast.error("Failed to delete style", err?.message || "Please try again.");
          }
        }}
        title="Delete Style"
        description={`Are you sure you want to delete "${deletingStyle?.name}"? Its Colors and Sizes will no longer be manageable. This action cannot be undone.`}
        confirmText="Delete"
        variant="destructive"
        isLoading={deleteStyleMutation.isPending}
      />
    </div>
  );
}
