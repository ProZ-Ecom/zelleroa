"use client";

import { useState, useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "@/components/ui/Toast";
import {
  useAdminProducts,
  useAdminProductsCount,
  useCreateProduct,
  useUpdateProduct,
  useDeleteProduct,
} from "@/features/products/hooks";
import { useCategories } from "@/features/categories/hooks";
import { useBrands } from "@/features/brands/hooks";
import { useHsnCodes } from "@/features/hsn-codes/hooks";
import { getHsnCodes } from "@/features/hsn-codes/api/get-hsn-codes";
import { createAdminProduct } from "@/features/products/api/get-products";
import { getAdminAttributes } from "@/features/attributes/api/get-attributes";
import type { VariationLevel } from "@/features/attributes/types";
import { DataTable } from "@/components/admin/data-table/DataTable";
import {
  AdminPageHeader,
  AdminContent,
} from "@/components/admin/AdminPageHeader";
import { AdminTableSkeleton } from "@/components/admin/AdminTableSkeleton";
import { ErrorState } from "@/components/ui/error-state";
import { Button } from "@/components/ui/button";
import Image from "next/image";
import { getImageUrl } from "@/lib/utils";
import { ExcelImportDialog } from "@/components/common/ExcelImportDialog";
import { NoImagePlaceholder } from "@/components/common/NoImagePlaceholder";
import { MissingImageBanner } from "@/components/common/MissingImageBanner";
import {
  createAdminProductSchema,
  productGenderEnum,
} from "@/features/products/validations/admin-product.schema";
import { Select } from "@/components/ui/select";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { BulkActionBar } from "@/components/admin/BulkActionBar";
import { useCatalogDelete } from "@/features/catalog/hooks/use-catalog-delete";
import { FormModal } from "@/components/common/FormModal";
import { SearchInput } from "@/components/ui/search-input";
import { ClearFiltersButton } from "@/components/common/clear-filters-button";
import { ExportButton } from "@/components/common/export-button";
import { exportDataToCsv } from "@/lib/export-csv";
import Link from "next/link";
import { Upload, Plus, Pencil, Trash2 } from "lucide-react";
import type { ColumnDef } from "@tanstack/react-table";
import type { AdminProductResponse } from "@/features/products/types";
import { ProductForm } from "@/features/products/components/ProductForm";
import { ProductAttributesPanel } from "@/features/products/components/ProductAttributesPanel";
import { ProductImageUploader } from "@/features/products/components/ProductImageUploader";
import { CanAct } from "@/features/access";

export default function AdminProductsPage() {
  const [search, setSearch] = useState("");
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>("");

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [isCreateOpen, setIsCreateOpen] = useState(false);

  const del = useCatalogDelete({
    endpoint: "/api/admin/products/bulk-delete",
    itemLabel: "Product",
    pluralLabel: "Products",
    impactInfo: "If deleted, all related styles and variants will also be deleted.",
    onDeleted: async () => {
      await syncAfterMutation(true);
    },
  });
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] =
    useState<AdminProductResponse | null>(null);
  const [onlyMissingImage, setOnlyMissingImage] = useState(false);
  // Once a new product is created, the modal switches to letting the admin
  // pick its Attributes (Color, Size...) right away - product_attribute_configs
  // needs an existing product row, so this can't happen before creation.
  const [createdProductId, setCreatedProductId] = useState<string | null>(null);
  const [createdProductName, setCreatedProductName] = useState<string>("");

  // Counted across the whole filtered set, not just the page on screen, so the
  // reminder still shows when the products without an image sit on a later page.
  const { data: counts, refetch: refetchCounts } = useAdminProductsCount({
    search: search || undefined,
    categoryId: selectedCategoryFilter || undefined,
  });

  const missingImageCount = counts?.withoutImage ?? 0;
  const activeMissingImageFilter =
    onlyMissingImage && (counts === undefined || missingImageCount > 0);

  // Main Products Query (filtered by search, category, and missingImage)
  const { data, isLoading, error, refetch } = useAdminProducts({
    page,
    pageSize,
    search: search || undefined,
    categoryId: selectedCategoryFilter || undefined,
    ...(activeMissingImageFilter ? { missingImage: true } : {}),
  });

  // Reference queries for categories filter & modal form dropdowns
  const isModalOpen = isCreateOpen || isEditOpen || isImportOpen;
  const { data: categoriesData, isLoading: isLoadingCategories } = useCategories({ pageSize: 500 });
  const { data: brandsData } = useBrands(
    { limit: 100 },
    { enabled: isCreateOpen || isEditOpen }
  );
  const { data: hsnData } = useHsnCodes(
    { pageSize: 100 },
    { enabled: isModalOpen }
  );

  // Fetch all pages of HSN Codes while Import modal is open so the Excel dropdown includes every active record
  const { data: allHsnForImport, isLoading: isLoadingImportHsn } = useQuery({
    queryKey: ["admin", "hsn-codes", "all-for-product-import"],
    enabled: isImportOpen,
    staleTime: 60 * 1000,
    queryFn: async () => {
      const first = await getHsnCodes({ page: 1, pageSize: 100 });
      const list = [...(first.data ?? [])];
      const totalPages = first.meta?.totalPages ?? 1;
      for (let p = 2; p <= totalPages; p++) {
        const res = await getHsnCodes({ page: p, pageSize: 100 });
        list.push(...(res.data ?? []));
      }
      return list;
    },
  });

  // Fetch all active Attributes while Import modal is open for the multi-select Attributes dropdown
  const { data: allAttributesForImport, isLoading: isLoadingImportAttributes } = useQuery({
    queryKey: ["admin", "attributes", "all-for-product-import"],
    enabled: isImportOpen,
    staleTime: 60 * 1000,
    queryFn: async () => {
      const first = await getAdminAttributes({ page: 1, pageSize: 100 });
      const list = [...(first.data ?? [])];
      const totalPages = first.meta?.totalPages ?? 1;
      for (let p = 2; p <= totalPages; p++) {
        const res = await getAdminAttributes({ page: p, pageSize: 100 });
        list.push(...(res.data ?? []));
      }
      return list;
    },
  });

  const createMutation = useCreateProduct();
  const updateMutation = useUpdateProduct();
  const deleteMutation = useDeleteProduct();

  const handleClearFilters = () => {
    setSearch("");
    setSelectedCategoryFilter("");
    setOnlyMissingImage(false);
    setPage(1);
  };

  const hasActiveFilters =
    search.trim() !== "" ||
    selectedCategoryFilter !== "" ||
    activeMissingImageFilter;

  const syncAfterMutation = async (stepBackOnEmpty = false) => {
    if (stepBackOnEmpty && products.length === 1 && page > 1) {
      setPage(page - 1);
    }
    refetch();
    const countsRes = await refetchCounts();
    if (onlyMissingImage && (countsRes.data?.withoutImage ?? 0) === 0) {
      setOnlyMissingImage(false);
      setPage(1);
    }
  };

  const products = data?.data ?? [];
  const categories = categoriesData?.data ?? [];
  const brands = brandsData?.data ?? [];
  const hsnCodes = hsnData?.data ?? [];
  const importHsnCodes = (allHsnForImport ?? hsnCodes).filter((h) => h.isActive !== false);
  const importAttributes = useMemo(() => {
    const active = (allAttributesForImport ?? []).filter((a) => a.isActive !== false);
    const priority = (attr: (typeof active)[number]) => {
      const name = attr.name.trim().toLowerCase();
      const slug = attr.slug.trim().toLowerCase();
      if (attr.type === "color" || name === "color" || name === "colour" || slug === "color") {
        return 0;
      }
      if (name === "size" || slug === "size") return 1;
      return 2;
    };
    return [...active].sort((a, b) => priority(a) - priority(b) || a.name.localeCompare(b.name));
  }, [allAttributesForImport]);

  // Filter Options for category dropdown in toolbar
  const categoryFilterOptions = useMemo(() => {
    return [
      { value: "", label: "All Categories" },
      ...[...categories]
        .filter((c: { parentId?: string | number | null }) => !c.parentId)
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
        .map((c: { uuid?: string; id?: string | number; name: string }) => ({
          value: String(c.uuid || c.id),
          label: c.name,
        })),
    ];
  }, [categories]);

  // Options for form dropdowns (strictly the master categories, sorted by sortOrder)
  const categoryOptions = useMemo(() => {
    return [...categories]
      .filter((c: { parentId?: string | number | null }) => !c.parentId)
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
      .map((c: { id?: string | number; uuid?: string; name: string; slug: string }) => ({
        value: String(c.id || c.uuid),
        label: c.name,
        slug: c.slug,
      }));
  }, [categories]);

  const categoryLookupEntries = useMemo(
    () => categoryOptions.map((c) => ({ key: c.label, value: c.slug })),
    [categoryOptions]
  );

  const brandOptions = useMemo(() => {
    return brands.map((b: any) => ({
      value: b.uuid || String(b.id),
      label: b.name,
      slug: b.slug,
    }));
  }, [brands]);

  const hsnOptions = useMemo(() => {
    return hsnCodes.map((h) => ({
      value: h.id,
      label: `${h.code}${h.description ? ` (${h.description})` : ""}`,
    }));
  }, [hsnCodes]);

  const columns: ColumnDef<AdminProductResponse>[] = [
    {
      id: "image",
      header: "Image",
      cell: ({ row }) =>
        row.original.imageUrl ? (
          <div className="h-12 w-12 overflow-hidden rounded-xl bg-[var(--color-neutral-100)] ring-1 ring-black/5 shadow-sm">
            <Image
              src={getImageUrl(row.original.imageUrl)}
              alt={row.original.imageAlt || row.original.name}
              width={48}
              height={48}
              className="h-full w-full object-cover"
            />
          </div>
        ) : (
          <NoImagePlaceholder size={48} />
        ),
    },
    {
      accessorKey: "name",
      header: "Product Name",
      cell: ({ row }) => (
        <Link
          href={`/admin/dashboard/products/${row.original.id}`}
          className="group block cursor-pointer"
        >
          <p className="font-semibold text-secondary-600 underline-offset-2 group-hover:underline transition-colors">
            {row.original.name}
          </p>
          <p className="text-xs text-[var(--color-neutral-500)] mt-0.5">
            {row.original.slug}
          </p>
        </Link>
      ),
    },
    {
      accessorKey: "categoryName",
      header: "Category",
      cell: ({ row }) => (
        <span className="text-[var(--color-neutral-700)]">
          {row.original.categoryName || "—"}
        </span>
      ),
    },
    {
      accessorKey: "gender",
      header: "Gender",
      cell: ({ row }) => {
        const g = row.original.gender;
        const labels: Record<string, string> = {
          men: "Men",
          women: "Women",
          kids: "Kids",
          unisex: "Unisex",
          not_applicable: "N/A",
        };
        return (
          <span className="text-[var(--color-neutral-700)]">
            {g ? labels[g] ?? g : "—"}
          </span>
        );
      },
    },
    {
      accessorKey: "hsnCodeName",
      header: "HSN Code",
      cell: ({ row }) => (
        <span className="font-medium text-[var(--color-neutral-700)]">
          {row.original.hsnCodeName || "—"}
        </span>
      ),
    },
    // {
    //   accessorKey: "createdAt",
    //   header: "Created Date",
    //   cell: ({ row }) => (
    //     <span className="text-[var(--color-neutral-700)]">
    //       {new Date(row.original.createdAt).toLocaleDateString("en-IN")}
    //     </span>
    //   ),
    // },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => (
        <div className="flex items-center justify-center gap-1.5">
          <CanAct action="UPDATE">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => {
                setSelectedProduct(row.original);
                setIsEditOpen(true);
              }}
              title="Edit Product"
            >
              <Pencil className="h-4 w-4 text-[var(--color-neutral-500)]" />
            </Button>
          </CanAct>

          <CanAct action="DELETE">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => del.openSingleDelete(row.original.id, row.original.name)}
              title="Delete Product"
            >
              <Trash2 className="h-4 w-4 text-[var(--color-error-600)]" />
            </Button>
          </CanAct>
        </div>
      ),
    },
  ];

  if (isLoading && !data) {
    return <AdminTableSkeleton />;
  }

  if (error) {
    const errorMsg =
      (error as any)?.message ||
      (error as any)?.response?.data?.message ||
      "Failed to load products";
    return (
      <ErrorState
        title={errorMsg.includes("permission") ? "You don't have permission" : "Something went wrong"}
        message={errorMsg}
        onRetry={() => refetch()}
      />
    );
  }

  return (
    <div className="flex flex-1 min-h-0 flex-col">
      <AdminPageHeader
        title="Product Management"
        description="Manage your product catalog, categories, brands, and taxes."
      />

      <AdminContent className="flex-1 min-h-0">
        <div className="flex h-full flex-col bg-[var(--color-background)] py-1 rounded-2xl">
          <div className="flex-shrink-0 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
              <SearchInput
                placeholder="Search products..."
                value={search}
                onSearch={(val) => {
                  setSearch(val);
                  setPage(1);
                }}
                className="w-full max-w-md"
              />

              <div className="w-full sm:w-64">
                <Select
                  value={selectedCategoryFilter}
                  onValueChange={(val) => {
                    setSelectedCategoryFilter(val);
                    setPage(1);
                  }}
                  options={categoryFilterOptions}
                  placeholder="All Categories"
                />
              </div>

              {hasActiveFilters && <ClearFiltersButton onClick={handleClearFilters} />}
            </div>
            <div className="flex items-center gap-2">
              <ExportButton
                onClick={() =>
                  exportDataToCsv(
                    products,
                    "products",
                    [
                      { header: "Product Name", accessor: (p) => p.name },
                      { header: "Product Code", accessor: (p) => p.slug },
                      { header: "Category", accessor: (p) => p.categoryName || "—" },
                      { header: "Brand", accessor: (p) => p.brandName || "—" },
                      { header: "Gender", accessor: (p) => p.gender || "—" },
                      { header: "HSN Code", accessor: (p) => p.hsnCodeName || "—" },
                      { header: "Status", accessor: (p) => (p.isActive ? "Active" : "Inactive") },
                    ]
                  )
                }
                disabled={!products.length}
              />

              <Button
                variant="outline"
                onClick={() => setIsImportOpen(true)}
                className="h-11 rounded-xl px-5 text-sm font-semibold"
              >
                <Upload className="mr-2 h-4 w-4" />
                Import
              </Button>

              <CanAct action="CREATE">
                <Button
                  onClick={() => setIsCreateOpen(true)}
                  className="h-11 rounded-xl bg-stone-900 hover:bg-stone-800 text-[#D4AF37] border border-[#D4AF37]/30 shadow-xs px-5 text-sm font-semibold transition-colors"
                >
                  <Plus className="mr-2 h-4 w-4 text-[#D4AF37]" />
                  Add Product
                </Button>
              </CanAct>
            </div>
          </div>

          <MissingImageBanner
            count={missingImageCount}
            noun="products"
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

          <div className="mt-6 flex-1 min-h-0 flex flex-col gap-3">
            <BulkActionBar
              selectedCount={del.selectedIds.length}
              onClear={del.clearSelection}
              onDelete={del.openBulkDelete}
              isDeleting={del.isDeleting}
            />
            <DataTable
              columns={columns}
              data={products}
              selectable
              getRowId={(r) => r.id}
              selectedIds={del.selectedIds}
              onSelectedIdsChange={del.setSelectedIds}
              pageSize={pageSize}
              pageSizeOptions={[10, 20, 30, 50]}
              page={data?.meta?.page ?? page}
              totalPages={data?.meta?.totalPages ?? Math.max(1, Math.ceil((data?.meta?.total ?? products.length) / pageSize))}
              totalItems={data?.meta?.total ?? products.length}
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

      {/* CREATE MODAL */}
      <ExcelImportDialog
        open={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        title="Products"
        sampleFileName="products"
        sampleLoading={isLoadingCategories || isLoadingImportHsn || isLoadingImportAttributes}
        columns={[
          { key: "name", header: "Product Name", required: true, info: "Product name, max 200 characters.", samples: ["Cotton Kurti", "Silk Saree", "Kids T-Shirt"] },
          { key: "slug", header: "Product Code", required: true, info: "Your part of the code (e.g. KURTI_01). Capital letters, spaces become _. The category code is added in front automatically.", samples: ["KURTI_01", "SAREE_01", "TSHIRT_01"] },
          {
            key: "category",
            header: "Category Name",
            required: true,
            info: "Select a created category from the dropdown.",
            options: categoryOptions.map((c) => c.label),
            samples: [
              categoryOptions[0]?.label ?? "Women",
              categoryOptions[1]?.label ?? categoryOptions[0]?.label ?? "Women",
              categoryOptions[2]?.label ?? categoryOptions[0]?.label ?? "Kids",
            ],
          },
          {
            key: "categoryCode",
            header: "Category Code",
            readOnlyLookup: {
              sourceKey: "category",
              entries: categoryLookupEntries,
            },
            info: "Auto-fills from Category Name (read-only).",
            samples: [
              categoryOptions[0]?.slug ?? "",
              categoryOptions[1]?.slug ?? categoryOptions[0]?.slug ?? "",
              categoryOptions[2]?.slug ?? categoryOptions[0]?.slug ?? "",
            ],
          },
          {
            key: "hsn",
            header: "HSN Code",
            required: true,
            info: "Select an existing HSN code from the dropdown (e.g. 6109).",
            options: importHsnCodes.map((h) => h.code),
            samples: [
              importHsnCodes[0]?.code ?? "6104",
              importHsnCodes[1]?.code ?? importHsnCodes[0]?.code ?? "5007",
              importHsnCodes[2]?.code ?? importHsnCodes[0]?.code ?? "6109",
            ],
          },
          {
            key: "gender",
            header: "Gender",
            required: true,
            info: "Select one from the dropdown: men, women, kids, unisex, not_applicable.",
            options: [...productGenderEnum.options],
            samples: ["women", "women", "kids"],
          },
          ...importAttributes.map((attr) => {
            const defaultLevelLabel = attr.type === "color" ? "Variant" : "SKU";
            const isPrimaryDefault =
              attr.type === "color" || attr.name.trim().toLowerCase() === "size";
            return {
              key: `attr_${attr.id}`,
              header: attr.name,
              info: `Select Yes (uses ${defaultLevelLabel}), Variant, SKU, or Info to attach ${attr.name} — or No / blank to skip.`,
              options: ["Yes", "No", "Variant", "SKU", "Info"],
              samples: [
                isPrimaryDefault ? "Yes" : "No",
                isPrimaryDefault ? "Yes" : "No",
                isPrimaryDefault ? "Yes" : "No",
              ],
            };
          }),
        ]}
        hint="Category and HSN Code must already exist (pick from the Excel cell dropdowns). Category Code auto-fills from Category Name and is locked from editing. Under each attribute column (Color, Size, etc.), pick Yes (uses default Variant/SKU), Variant, SKU, or Info — or leave blank / No."
        imageNotice="Product images cannot be sent in an Excel file. Imported products are created without one — open each product after the import to upload its images."
        prepare={(row) => {
          const find = <T,>(list: T[], key: (item: T) => string, value: unknown) =>
            list.find((item) => key(item).trim().toLowerCase() === String(value ?? "").trim().toLowerCase());

          const category = find(categoryOptions, (c) => c.label, row.category);
          if (!category) return { error: `Category "${row.category ?? ""}" not found` };

          const categoryCodeRaw = String(row.categoryCode ?? "").trim();
          if (
            categoryCodeRaw &&
            categoryCodeRaw.toLowerCase() !== category.slug.trim().toLowerCase()
          ) {
            return {
              error: `Category Code "${categoryCodeRaw}" does not match "${category.label}" (${category.slug})`,
            };
          }

          const hsnRaw = String(row.hsn ?? "").trim().toLowerCase();
          const hsn = importHsnCodes.find((h) => h.code.trim().toLowerCase() === hsnRaw);
          if (!hsn) return { error: `HSN code "${row.hsn ?? ""}" not found` };

          const parsedAttributes: Array<{ attributeId: string; variationLevel: VariationLevel }> = [];
          for (const attr of importAttributes) {
            const cellRaw = row[`attr_${attr.id}`];
            const valText = cellRaw === undefined || cellRaw === null ? "" : String(cellRaw).trim();
            if (!valText) continue;

            const normalized = valText.toLowerCase();
            if (normalized === "no" || normalized === "false" || normalized === "0") {
              continue;
            }
            if (normalized === "yes" || normalized === "true" || normalized === "1") {
              parsedAttributes.push({
                attributeId: attr.id,
                variationLevel: attr.type === "color" ? "VARIANT" : "SKU",
              });
              continue;
            }
            if (normalized === "variant") {
              parsedAttributes.push({ attributeId: attr.id, variationLevel: "VARIANT" });
              continue;
            }
            if (normalized === "sku") {
              parsedAttributes.push({ attributeId: attr.id, variationLevel: "SKU" });
              continue;
            }
            if (normalized === "info") {
              parsedAttributes.push({ attributeId: attr.id, variationLevel: "INFO" });
              continue;
            }
            return {
              error: `Invalid value "${valText}" for "${attr.name}". Use Yes, No, Variant, SKU, or Info.`,
            };
          }

          const prefix = category.slug ? `${category.slug.toUpperCase()}_` : "";
          const suffix = String(row.slug ?? "").trim().toUpperCase().replace(/\s+/g, "_");
          return {
            name: row.name,
            slug: suffix ? `${prefix}${suffix}` : "",
            categoryId: category.value,
            hsnCodeId: hsn.id,
            gender: typeof row.gender === "string" ? row.gender.toLowerCase().replace(/\s+/g, "_") : row.gender,
            ...(parsedAttributes.length > 0 ? { attributes: parsedAttributes } : {}),
          };
        }}
        schema={createAdminProductSchema}
        createRow={(payload) => createAdminProduct(payload)}
        onImported={() => {
          refetch();
          refetchCounts();
        }}
      />

      <FormModal
        open={isCreateOpen}
        onClose={() => {
          setIsCreateOpen(false);
          setCreatedProductId(null);
          setCreatedProductName("");
          void syncAfterMutation();
        }}
        title={createdProductId ? "Choose Attributes" : "Add Product"}
        description={
          createdProductId
            ? `Pick which attributes (Color, Size, Material...) apply to "${createdProductName}". You can change this anytime from the product's page.`
            : "Create a new product"
        }
        size="lg"
      >
        {createdProductId ? (
          <div className="space-y-5">
            <div>
              <h3 className="text-sm font-bold text-neutral-900 mb-3">Product Images</h3>
              <ProductImageUploader
                productUuid={createdProductId}
                productName={createdProductName}
              />
            </div>
            <ProductAttributesPanel productUuid={createdProductId} />
            <div className="flex justify-end pt-2 border-t border-neutral-100">
              <Button
                type="button"
                onClick={() => {
                  setIsCreateOpen(false);
                  setCreatedProductId(null);
                  setCreatedProductName("");
                  void syncAfterMutation();
                }}
                className="h-10 rounded-xl bg-theme-primary hover:bg-theme-primary-hover px-5 text-sm font-semibold text-white transition-colors"
              >
                Done
              </Button>
            </div>
          </div>
        ) : (
          <ProductForm
            categories={categoryOptions}
            brands={brandOptions}
            hsnCodes={hsnOptions}
            isLoading={createMutation.isPending}
            submitLabel="Next: Attributes"
            onSubmit={async (formData) => {
              try {
                const payload = {
                  name: formData.name,
                  slug: formData.slug,
                  categoryId: formData.categoryId,
                  brandId: formData.brandId,
                  hsnCodeId: formData.hsnCodeId,
                  gender: formData.gender,
                };

                const created = await createMutation.mutateAsync(payload);
                toast.success("Product created", `"${formData.name}" is ready for attributes.`);

                if (created?.data?.id) {
                  setCreatedProductId(created.data.id);
                  setCreatedProductName(formData.name);
                } else {
                  setIsCreateOpen(false);
                  void syncAfterMutation();
                }
              } catch (err: any) {
                toast.error("Failed to create product", err?.message || "Please try again.");
              }
            }}
          />
        )}
      </FormModal>

      {/* EDIT MODAL */}
      <FormModal
        open={isEditOpen}
        onClose={() => {
          setIsEditOpen(false);
          setSelectedProduct(null);
          void syncAfterMutation();
        }}
        title="Update Product"
        description="Update the selected product"
        size="lg"
      >
        {selectedProduct && (
          <ProductForm
            key={selectedProduct.id}
            initialData={{
              name: selectedProduct.name,
              slug: selectedProduct.slug,
              categoryId: selectedProduct.categoryId || "",
              brandId: selectedProduct.brandId || "",
              hsnCodeId: selectedProduct.hsnCodeId || "",
              gender: selectedProduct.gender || "unisex",
            }}
            isEditing
            categories={categoryOptions}
            brands={brandOptions}
            hsnCodes={hsnOptions}
            isLoading={updateMutation.isPending}
            submitLabel="Update Product"
            onSubmit={async (formData) => {
              try {
                const payload = {
                  name: formData.name,
                  slug: formData.slug,
                  categoryId: formData.categoryId,
                  brandId: formData.brandId,
                  hsnCodeId: formData.hsnCodeId,
                  gender: formData.gender,
                };

                await updateMutation.mutateAsync({
                  uuid: selectedProduct.id,
                  data: payload,
                });
                toast.success("Product updated", `"${formData.name}" was saved successfully.`);

                setIsEditOpen(false);
                setSelectedProduct(null);
                void syncAfterMutation();
              } catch (err: any) {
                toast.error("Failed to update product", err?.message || "Please try again.");
              }
            }}
          />
        )}

        {selectedProduct && (
          <div className="mt-8 pt-6 border-t border-neutral-100">
            <h3 className="text-sm font-bold text-neutral-900 mb-3">Product Images</h3>
            <ProductImageUploader
              productUuid={selectedProduct.id}
              productName={selectedProduct.name}
            />
          </div>
        )}

        {selectedProduct && (
          <div className="mt-8 pt-6 border-t border-neutral-100">
            <h3 className="text-sm font-bold text-neutral-900 mb-3">Attributes</h3>
            <ProductAttributesPanel productUuid={selectedProduct.id} />
          </div>
        )}
      </FormModal>

      {/* DELETE DIALOG */}
      <ConfirmDialog {...del.confirmProps} />
    </div>
  );
}
