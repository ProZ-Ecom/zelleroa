"use client";

import React, { useState } from "react";
import { FormModal } from "@/components/common/FormModal";
import { ExportButton } from "@/components/common/export-button";
import { exportDataToCsv } from "@/lib/export-csv";
import { CategoryForm } from "@/features/categories/components/CategoryForm";
import Image from "next/image";
import { toast } from "@/components/ui/Toast";
import {
  useCategories,
  useCategoriesCount,
  useDeleteCategory,
  useCreateCategory,
  useUpdateCategory,
} from "@/features/categories/hooks";
import { createCategory } from "@/features/categories/api/get-categories";
import { getImageUrl } from "@/lib/utils";
import { AdminPageHeader, AdminContent } from "@/components/admin/AdminPageHeader";
import { AdminTableSkeleton } from "@/components/admin/AdminTableSkeleton";
import { ErrorState } from "@/components/ui/error-state";
import { Button } from "@/components/ui/button";
import { formatSlug } from "@/components/forms/form-input";
import { ExcelImportDialog } from "@/components/common/ExcelImportDialog";
import { NoImagePlaceholder } from "@/components/common/NoImagePlaceholder";
import { MissingImageBanner } from "@/components/common/MissingImageBanner";
import { createAdminCategorySchema } from "@/features/categories/validations/admin-category.schema";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { BulkActionBar } from "@/components/admin/BulkActionBar";
import { useCatalogDelete } from "@/features/catalog/hooks/use-catalog-delete";
import { SearchInput } from "@/components/ui/search-input";
import { DataTable } from "@/components/admin/data-table/DataTable";
import { Upload, Plus, Pencil, Trash2 } from "lucide-react";
import type { ColumnDef } from "@tanstack/react-table";
import type { CategoryListItem } from "@/features/categories/types";
import { CanAct } from "@/features/access";

export default function AdminCategoriesPage() {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [onlyMissingImage, setOnlyMissingImage] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<CategoryListItem | null>(null);

  const { data: counts, refetch: refetchCounts } = useCategoriesCount({
    search: search || undefined,
  });

  const missingImageCount = counts?.withoutImage ?? 0;
  const activeMissingImageFilter =
    onlyMissingImage && (counts === undefined || missingImageCount > 0);

  const { data, isLoading, error, refetch } = useCategories({
    page,
    pageSize,
    search: search || undefined,
    ...(activeMissingImageFilter ? { missingImage: true } : {}),
  });

  const createMutation = useCreateCategory();
  const updateMutation = useUpdateCategory();

  const categories = data?.success && data.data ? data.data : [];
  const totalItems = data?.meta?.total ?? categories.length;

  const del = useCatalogDelete({
    endpoint: "/api/admin/categories/bulk-delete",
    itemLabel: "Category",
    pluralLabel: "Categories",
    impactInfo: "If deleted, all related products, styles, and variants will also be deleted.",
    onDeleted: async (deletedCount) => {
      if (categories.length <= deletedCount && page > 1) {
        setPage(page - 1);
      }
      refetch();
      const countsRes = await refetchCounts();
      if (onlyMissingImage && (countsRes.data?.withoutImage ?? 0) === 0) {
        setOnlyMissingImage(false);
        setPage(1);
      }
    },
  });
  const totalPages =
    data?.meta?.totalPages ?? Math.max(1, Math.ceil(totalItems / pageSize));

  const columns: ColumnDef<CategoryListItem, unknown>[] = [
    {
      id: "image",
      header: "Image",
      cell: ({ row }) =>
        row.original.icon ? (
          <div className="h-12 w-12 overflow-hidden rounded-xl bg-[var(--color-neutral-100)] ring-1 ring-black/5 shadow-sm transition-transform duration-200 group-hover:scale-105">
            <Image
              src={getImageUrl(row.original.icon)}
              alt={row.original.name}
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
      header: "Category Name",
      cell: ({ row }) => (
        <p className="font-semibold text-[var(--color-neutral-900)]">{row.original.name}</p>
      ),
    },
    {
      accessorKey: "slug",
      header: "Category Code",
      cell: ({ row }) => (
        <span className="inline-flex items-center rounded-full bg-[var(--color-neutral-100)] px-2.5 py-1 font-mono text-xs font-medium uppercase tracking-wide text-[var(--color-neutral-600)] ring-1 ring-inset ring-black/5">
          {row.original.slug}
        </span>
      ),
    },
    // {
    //   id: "type",
    //   header: "Category Type",
    //   cell: ({ row }) => {
    //     const isRoot = !row.original.parentId;
    //     const parentName = row.original.parentName;
    //     return isRoot ? (
    //       <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 ring-1 ring-inset ring-blue-600/20">
    //         Main Department
    //       </span>
    //     ) : (
    //       <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-600/20">
    //         {parentName ? `Sub: ${parentName}` : "Subcategory"}
    //       </span>
    //     );
    //   },
    // },
    {
      accessorKey: "sortOrder",
      header: "Sort Order",
      cell: ({ row }) => (
        <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-lg bg-[var(--color-neutral-50)] px-2 text-sm font-semibold tabular-nums text-[var(--color-neutral-700)] ring-1 ring-inset ring-black/5">
          {row.original.sortOrder}
        </span>
      ),
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => (
        <div className="flex items-center justify-center gap-1.5">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Edit category"
            className="rounded-xl hover:bg-[var(--color-neutral-100)]"
            onClick={() => {
              setSelectedCategory(row.original);
              setIsEditOpen(true);
            }}
          >
            <Pencil className="h-4 w-4 text-[var(--color-neutral-500)]" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Delete category"
            className="rounded-xl hover:bg-red-50"
            onClick={() => del.openSingleDelete(String(row.original.id), row.original.name)}
          >
            <Trash2 className="h-4 w-4 text-[var(--color-error-600)]" />
          </Button>
        </div>
      ),
    },
  ];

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
            title="Categories"
            description="Manage your product categories (e.g. Women, Men, Beauty)."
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
                You don&apos;t have permission to view Categories. Please contact your administrator.
              </p>
            </div>
          </AdminContent>
        </div>
      );
    }

    return <ErrorState message="Failed to load categories" onRetry={() => refetch()} />;
  }

  if (isLoading && !data) {
    return <AdminTableSkeleton />;
  }

  return (
    <div className="flex flex-1 min-h-0 flex-col">
      <AdminPageHeader
        title="Categories"
        description="Manage your product categories (e.g. Women, Men, Beauty)."
      />
      <AdminContent className="flex-1 min-h-0">
        <div className="flex h-full flex-col bg-[var(--color-background)] py-1 rounded-2xl">
          <div className="flex-shrink-0 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <SearchInput
              placeholder="Search categories..."
              defaultValue={search}
              onSearch={(val) => {
                setSearch(val);
                setPage(1);
              }}
              className="w-full max-w-md"
            />
            <div className="flex items-center gap-2">
              <ExportButton
                onClick={() =>
                  exportDataToCsv(
                    categories,
                    "categories",
                    [
                      { header: "Category Name", accessor: (category) => category.name },
                      { header: "Category Code", accessor: (category) => category.slug },
                      { header: "Description", accessor: (category) => category.description || "" },
                      { header: "Sort Order", accessor: (category) => category.sortOrder },
                      { header: "Status", accessor: (category) => (category.isActive ? "Active" : "Inactive") },
                    ]
                  )
                }
                disabled={!categories.length}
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
                  type="button"
                  onClick={() => setIsCreateOpen(true)}
                  className="h-11 rounded-xl bg-stone-900 hover:bg-stone-800 text-[#D4AF37] border border-[#D4AF37]/30 shadow-xs px-5 text-sm font-semibold transition-colors"
                >
                  <Plus className="mr-2 h-4 w-4 text-[#D4AF37]" />
                  Add Category
                </Button>
              </CanAct>
            </div>
          </div>

          <MissingImageBanner
            count={missingImageCount}
            noun="categories"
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
              data={categories}
              selectable
              getRowId={(r) => String(r.id)}
              selectedIds={del.selectedIds}
              onSelectedIdsChange={del.setSelectedIds}
              pageSize={pageSize}
              pageSizeOptions={[10, 20, 30, 50]}
              page={data?.meta?.page ?? page}
              totalPages={totalPages}
              totalItems={totalItems}
              onPageChange={setPage}
              onPageSizeChange={(newSize) => {
                setPageSize(newSize);
                setPage(1);
              }}
              emptyMessage="No categories found."
              className="bg-white border border-cream-border [&_th]:!bg-stone-900 [&_th]:!text-[#D4AF37] [&_th_*]:!text-[#D4AF37] [&_th]:!font-bold [&_th]:!border-b [&_th]:!border-stone-800 [&_th]:shadow-[0_1px_3px_rgba(28,25,23,0.2)] [&_th_svg]:!text-[#D4AF37]"
              tableClassName="[&_th]:!bg-stone-900 [&_th]:!text-[#D4AF37] [&_th_*]:!text-[#D4AF37] [&_th]:!font-bold [&_th]:!border-b [&_th]:!border-stone-800 [&_th_svg]:!text-[#D4AF37]"
            />
          </div>
        </div>
      </AdminContent>

      <ConfirmDialog {...del.confirmProps} />
      <ExcelImportDialog
        open={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        title="Categories"
        sampleFileName="categories"
        columns={[
          { key: "name", header: "Category Name", required: true, info: "Top-level category name.", samples: ["Women", "Men", "Beauty"] },
          { key: "slug", header: "Category Code", info: "Capital letters, numbers and underscores only (e.g. SWEETS_SNACKS). Spaces become _ and other characters are removed. Generated from the name if blank.", samples: ["women", "men", "beauty"] },
          { key: "description", header: "Description", samples: ["Women's fashion", "Men's fashion", "Beauty and personal care"] },
          { key: "sortOrder", header: "Sort Order", info: "Whole number 0-100. Defaults to 0.", type: "number", samples: [1, 2, 3] },
        ]}
        hint="Top-level categories only."
        imageNotice="Category images cannot be sent in an Excel file. Imported categories show an empty image slot until you open each one and upload its image."
        prepare={(row) => ({
          ...row,
          slug: formatSlug(String(row.slug ?? row.name ?? "")),
          sortOrder: row.sortOrder ?? 0,
          parentId: null,
        })}
        schema={createAdminCategorySchema}
        createRow={(payload) => createCategory(payload)}
        onImported={() => {
          refetch();
          refetchCounts();
        }}
      />


      <FormModal
        open={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title="Add Category"
        description="Create a new top-level category"
      >
        <CategoryForm
          isLoading={createMutation.isPending}
          submitLabel="Create Category"
          onSubmit={async (data) => {
            try {
              const payload = {
                name: data.name,
                slug: data.slug,
                description: data.description,
                icon: data.image,
                sortOrder: Number(data.sortOrder),
                parentId: null,
              };

              await createMutation.mutateAsync(payload);
              toast.success("Category created", `"${data.name}" was added successfully.`);
              setIsCreateOpen(false);
              refetch();
              refetchCounts();
            } catch (err: any) {
              toast.error("Failed to create category", err?.message || "Please try again.");
            }
          }}
        />
      </FormModal>

      <FormModal
        open={isEditOpen}
        onClose={() => {
          setIsEditOpen(false);
          setSelectedCategory(null);
        }}
        title="Update Category"
        description="Update the selected category"
      >
        {selectedCategory && (
          <CategoryForm
            initialData={{
              name: selectedCategory.name,
              slug: selectedCategory.slug,
              description: selectedCategory.description,
              image: selectedCategory.icon,
              isActive: selectedCategory.isActive,
              sortOrder: selectedCategory.sortOrder,
            }}
            isEditing
            isLoading={updateMutation.isPending}
            submitLabel="Update Category"
            onSubmit={async (data) => {
              try {
                const payload = {
                  name: data.name,
                  slug: data.slug,
                  description: data.description,
                  icon: data.image,
                  sortOrder: Number(data.sortOrder),
                  parentId: null,
                };

                await updateMutation.mutateAsync({
                  id: selectedCategory.id,
                  data: payload,
                });
                toast.success("Category updated", `"${data.name}" was saved successfully.`);
                setIsEditOpen(false);
                setSelectedCategory(null);
                if (activeMissingImageFilter && data.image && categories.length === 1 && page > 1) {
                  setPage(page - 1);
                }
                refetch();
                const countsRes = await refetchCounts();
                if (onlyMissingImage && (countsRes.data?.withoutImage ?? 0) === 0) {
                  setOnlyMissingImage(false);
                  setPage(1);
                }
              } catch (err: any) {
                toast.error("Failed to update category", err?.message || "Please try again.");
              }
            }}
          />
        )}
      </FormModal>
    </div>
  );
}
