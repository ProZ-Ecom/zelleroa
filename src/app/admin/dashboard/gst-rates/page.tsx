"use client";

import { useState, useEffect } from "react";
import { toast } from "@/components/ui/Toast";
import { useGstRates } from "@/features/gst-rates/hooks/use-gst-rates";
import {
  useCreateGstRate,
  useUpdateGstRate,
  useDeleteGstRate,
} from "@/features/gst-rates/hooks/use-gst-rate-mutations";
import { createGstRate } from "@/features/gst-rates/api/get-gst-rates";

import { DataTable } from "@/components/admin/data-table/DataTable";
import {
  AdminPageHeader,
  AdminContent,
} from "@/components/admin/AdminPageHeader";
import { AdminTableSkeleton } from "@/components/admin/AdminTableSkeleton";
import { ErrorState } from "@/components/ui/error-state";
import { Button } from "@/components/ui/button";
import { ExcelImportDialog } from "@/components/common/ExcelImportDialog";
import { createAdminGstRateSchema } from "@/features/gst-rates/validations/admin-gst-rate.schema";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { FormModal } from "@/components/common/FormModal";
import { ExportButton } from "@/components/common/export-button";
import { exportDataToCsv } from "@/lib/export-csv";
import { SearchInput } from "@/components/ui/search-input";
import { Upload, Plus, Pencil, Trash2 } from "lucide-react";
import type { ColumnDef } from "@tanstack/react-table";
import type { AdminGstRateResponse } from "@/features/gst-rates/types";
import { GstRateForm } from "@/features/gst-rates/components/GstRateForm";
import { CanAct } from "@/features/access";

export default function AdminGstRatesPage() {
  const [search, setSearch] = useState("");

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [selectedGst, setSelectedGst] =
    useState<AdminGstRateResponse | null>(null);

  const { data, isLoading, error, refetch } = useGstRates({
  page,
  pageSize,
  search: search || undefined,
});

  const createMutation = useCreateGstRate();
  const updateMutation = useUpdateGstRate();
  const deleteMutation = useDeleteGstRate();

  const gstRates = data?.data ?? [];

  const columns: ColumnDef<AdminGstRateResponse>[] = [
    {
      accessorKey: "name",
      header: "GST Name",
      cell: ({ row }) => (
        <p className="font-semibold text-[var(--color-neutral-900)]">
          {row.original.name}
        </p>
      ),
    },
    {
      accessorKey: "cgstPercent",
      header: "CGST %",
      cell: ({ row }) => (
        <span className="text-[var(--color-neutral-700)]">
          {row.original.cgstPercent}%
        </span>
      ),
    },
    {
      accessorKey: "sgstPercent",
      header: "SGST %",
      cell: ({ row }) => (
        <span className="text-[var(--color-neutral-700)]">
          {row.original.sgstPercent}%
        </span>
      ),
    },
    {
      accessorKey: "igstPercent",
      header: "IGST %",
      cell: ({ row }) => (
        <span className="text-[var(--color-neutral-700)]">
          {row.original.igstPercent}%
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
          <Button
            variant="ghost"
            size="icon"
            onClick={() => {
              setSelectedGst(row.original);
              setIsEditOpen(true);
            }}
          >
            <Pencil className="h-4 w-4 text-[var(--color-neutral-500)]" />
          </Button>

          <Button
            variant="ghost"
            size="icon"
            onClick={() => setDeleteId(row.original.id)}
          >
            <Trash2 className="h-4 w-4 text-[var(--color-error-600)]" />
          </Button>
        </div>
      ),
    },
  ];

  if (isLoading && !data) {
    return <AdminTableSkeleton />;
  }

  if (error) {
    return (
      <ErrorState
        message="Failed to load GST rates"
        onRetry={() => refetch()}
      />
    );
  }

  return (
    <div className="flex flex-1 min-h-0 flex-col">
      <AdminPageHeader
        title="GST Rate Management"
        description="Manage GST rates for products."
      />

      <AdminContent className="flex-1 min-h-0">
        <div className="flex h-full flex-col bg-[var(--color-background)] py-1 rounded-2xl">
          <div className="flex-shrink-0 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <SearchInput
              placeholder="Search GST rates..."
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
                    gstRates,
                    "gst-rates",
                    [
                      { header: "GST Name", accessor: (g) => g.name },
                      { header: "CGST %", accessor: (g) => `${g.cgstPercent}%` },
                      { header: "SGST %", accessor: (g) => `${g.sgstPercent}%` },
                      { header: "IGST %", accessor: (g) => `${g.igstPercent}%` },
                    ]
                  )
                }
                disabled={!gstRates.length}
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
                  Add GST Rate
                </Button>
              </CanAct>
            </div>
          </div>

          <div className="mt-6 flex-1 min-h-0 flex flex-col">
            <DataTable
              columns={columns}
              data={gstRates}
              pageSize={pageSize}
              pageSizeOptions={[10, 20, 30, 50]}
              page={data?.meta?.page ?? page}
              totalPages={data?.meta?.totalPages ?? Math.max(1, Math.ceil((data?.meta?.total ?? gstRates.length) / pageSize))}
              totalItems={data?.meta?.total ?? gstRates.length}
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
      <ExcelImportDialog
        open={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        title="GST Rates"
        sampleFileName="gst-rates"
        columns={[
          { key: "name", header: "GST Rate Name", required: true, samples: ["GST 5%", "GST 12%", "GST 18%"] },
          { key: "cgstPercent", header: "CGST %", info: "0-100 (e.g. 2.5).", required: true, type: "number", samples: [2.5, 6, 9] },
          { key: "sgstPercent", header: "SGST %", info: "0-100 (e.g. 2.5).", required: true, type: "number", samples: [2.5, 6, 9] },
          { key: "igstPercent", header: "IGST %", info: "0-100, usually CGST + SGST (e.g. 5).", required: true, type: "number", samples: [5, 12, 18] },
        ]}
        schema={createAdminGstRateSchema}
        createRow={(payload) => createGstRate(payload)}
        onImported={() => refetch()}
      />


      <FormModal
        open={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title="Add GST Rate"
        description="Create a new GST rate"
      >
        <GstRateForm
          isLoading={createMutation.isPending}
          submitLabel="Create GST Rate"
          onSubmit={async (formData) => {
            try {
              await createMutation.mutateAsync(formData);
              toast.success("GST Rate created", `"${formData.name}" was added successfully.`);
              setIsCreateOpen(false);
            } catch (err: any) {
              toast.error("Failed to create GST rate", err?.message || "Please try again.");
            }
          }}
        />
      </FormModal>

      <FormModal
        open={isEditOpen}
        onClose={() => {
          setIsEditOpen(false);
          setSelectedGst(null);
        }}
        title="Update GST Rate"
        description="Update the selected GST rate"
      >
        {selectedGst && (
          <GstRateForm
            initialData={{
              name: selectedGst.name,
              cgstPercent: selectedGst.cgstPercent,
              sgstPercent: selectedGst.sgstPercent,
              igstPercent: selectedGst.igstPercent,
            }}
            isEditing
            isLoading={updateMutation.isPending}
            submitLabel="Update GST Rate"
            onSubmit={async (formData) => {
              try {
                await updateMutation.mutateAsync({
                  uuid: selectedGst.id,
                  data: formData,
                });
                toast.success("GST Rate updated", `"${formData.name}" was saved successfully.`);
                setIsEditOpen(false);
                setSelectedGst(null);
                refetch();
              } catch (err: any) {
                toast.error("Failed to update GST rate", err?.message || "Please try again.");
              }
            }}
          />
        )}
      </FormModal>

      <ConfirmDialog
        open={!!deleteId}
        onClose={() => setDeleteId(null)}
        onConfirm={async () => {
          if (deleteId) {
            try {
              await deleteMutation.mutateAsync(deleteId);
              toast.success("GST Rate deleted", "The GST rate was removed successfully.");
              setDeleteId(null);
            } catch (err: any) {
              toast.error("Failed to delete GST rate", err?.message || "Please try again.");
            }
          }
        }}
        title="Delete GST Rate"
        description="Are you sure you want to delete this GST rate? This action cannot be undone."
        confirmText="Delete"
        variant="destructive"
        isLoading={deleteMutation.isPending}
      />
    </div>
  );
}