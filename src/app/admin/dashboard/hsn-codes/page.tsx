"use client";

import { useState, useEffect } from "react";
import { toast } from "@/components/ui/Toast";
import {
  useHsnCodes,
  useCreateHsnCode,
  useUpdateHsnCode,
  useDeleteHsnCode,
} from "@/features/hsn-codes/hooks";
import { createHsnCode } from "@/features/hsn-codes/api/get-hsn-codes";
import { useGstRates } from "@/features/gst-rates/hooks/use-gst-rates";
import { DataTable } from "@/components/admin/data-table/DataTable";
import {
  AdminPageHeader,
  AdminContent,
} from "@/components/admin/AdminPageHeader";
import { AdminTableSkeleton } from "@/components/admin/AdminTableSkeleton";
import { ErrorState } from "@/components/ui/error-state";
import { Button } from "@/components/ui/button";
import { ExcelImportDialog } from "@/components/common/ExcelImportDialog";
import { createAdminHsnCodeSchema } from "@/features/hsn-codes/validations/admin-hsn-code.schema";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { FormModal } from "@/components/common/FormModal";
import { ExportButton } from "@/components/common/export-button";
import { exportDataToCsv } from "@/lib/export-csv";
import { SearchInput } from "@/components/ui/search-input";
import { Upload, Plus, Pencil, Trash2 } from "lucide-react";
import type { ColumnDef } from "@tanstack/react-table";
import type { AdminHsnCodeResponse } from "@/features/hsn-codes/types";
import { HsnCodeForm } from "@/features/hsn-codes/components/HsnCodeForm";
import { CanAct } from "@/features/access";

export default function AdminHsnCodesPage() {
  const [search, setSearch] = useState("");

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [selectedHsn, setSelectedHsn] =
    useState<AdminHsnCodeResponse | null>(null);

  const { data, isLoading, error, refetch } = useHsnCodes({
  page,
  pageSize,
  search: search || undefined,
});

  const { data: gstData, isLoading: isLoadingGstRates } = useGstRates({ pageSize: 100 });

  const createMutation = useCreateHsnCode();
  const updateMutation = useUpdateHsnCode();
  const deleteMutation = useDeleteHsnCode();

  const hsnCodes = data?.data ?? [];
  const activeGstRates = (gstData?.data ?? []).filter((g) => g.isActive !== false);
  const importGstNames = activeGstRates.map((g) => g.name);

  const gstMap = new Map(
    (gstData?.data ?? []).map((gst) => [gst.id, gst])
  );

  const columns: ColumnDef<AdminHsnCodeResponse>[] = [
    {
      accessorKey: "code",
      header: "HSN Code",
      cell: ({ row }) => (
        <p className="font-semibold text-[var(--color-neutral-900)]">
          {row.original.code}
        </p>
      ),
    },
    {
      accessorKey: "description",
      header: "Description",
      cell: ({ row }) => (
        <span className="text-[var(--color-neutral-700)]">
          {row.original.description || "-"}
        </span>
      ),
    },
    {
      accessorKey: "gstRateId",
      header: "GST Rate",
      cell: ({ row }) => {
        const gst = gstMap.get(row.original.gstRateId || "");
        return (
          <span className="text-[var(--color-neutral-700)]">
            {gst ? `${gst.name} (${gst.igstPercent}%)` : "-"}
          </span>
        );
      },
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
              setSelectedHsn(row.original);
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
        message="Failed to load HSN codes"
        onRetry={() => refetch()}
      />
    );
  }

  return (
    <div className="flex flex-1 min-h-0 flex-col">
      <AdminPageHeader
        title="HSN Code Management"
        description="Manage HSN codes and GST mappings."
      />

      <AdminContent className="flex-1 min-h-0">
        <div className="flex h-full flex-col bg-[var(--color-background)] py-1 rounded-2xl">
          <div className="flex-shrink-0 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <SearchInput
              placeholder="Search HSN codes..."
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
                    hsnCodes,
                    "hsn-codes",
                    [
                      { header: "HSN Code", accessor: (h) => h.code },
                      { header: "Description", accessor: (h) => h.description || "—" },
                      {
                        header: "GST Rate",
                        accessor: (h) => {
                          const gst = gstMap.get(h.gstRateId || "");
                          return gst ? `${gst.name} (${gst.igstPercent}%)` : "—";
                        },
                      },
                    ]
                  )
                }
                disabled={!hsnCodes.length}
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
                  Add HSN Code
                </Button>
              </CanAct>
            </div>
          </div>

          <div className="mt-6 flex-1 min-h-0 flex flex-col">
            <DataTable
              columns={columns}
              data={hsnCodes}
              pageSize={pageSize}
              pageSizeOptions={[10, 20, 30, 50]}
              page={data?.meta?.page ?? page}
              totalPages={data?.meta?.totalPages ?? Math.max(1, Math.ceil((data?.meta?.total ?? hsnCodes.length) / pageSize))}
              totalItems={data?.meta?.total ?? hsnCodes.length}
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
        title="HSN Codes"
        sampleFileName="hsn-codes"
        sampleLoading={isLoadingGstRates}
        columns={[
          { key: "code", header: "HSN Code", required: true, samples: ["1006", "6109", "3304"] },
          { key: "description", header: "Description", samples: ["Rice", "T-shirts, knitted", "Beauty or make-up preparations"] },
          {
            key: "gstRateName",
            header: "GST Rate Name",
            info: "Select an existing GST rate from the dropdown.",
            required: true,
            options: importGstNames,
            samples: [
              importGstNames[0] ?? "GST 5%",
              importGstNames[1] ?? importGstNames[0] ?? "GST 12%",
              importGstNames[2] ?? importGstNames[0] ?? "GST 18%",
            ],
          },
        ]}
        hint="GST Rate Name must already exist (pick from the Excel cell dropdown)."
        prepare={(row) => {
          const name = String(row.gstRateName ?? "").trim().toLowerCase();
          const gst = gstData?.data.find((g) => g.name.trim().toLowerCase() === name);
          if (!gst) return { error: `GST rate "${row.gstRateName ?? ""}" not found` };
          return { code: row.code, description: row.description, gstRateId: gst.id };
        }}
        schema={createAdminHsnCodeSchema}
        createRow={(payload) => createHsnCode(payload)}
        onImported={() => refetch()}
      />


      <FormModal
        open={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title="Add HSN Code"
        description="Create a new HSN code"
      >
        <HsnCodeForm
          isLoading={createMutation.isPending}
          submitLabel="Create HSN Code"
          onSubmit={async (formData) => {
            try {
              await createMutation.mutateAsync({
                code: formData.code,
                description: formData.description || null,
                gstRateId: formData.gstRateId,
              });
              toast.success("HSN Code created", `HSN Code "${formData.code}" was added successfully.`);
              setIsCreateOpen(false);
            } catch (err: any) {
              toast.error("Failed to create HSN code", err?.message || "Please try again.");
            }
          }}
        />
      </FormModal>

      <FormModal
        open={isEditOpen}
        onClose={() => {
          setIsEditOpen(false);
          setSelectedHsn(null);
        }}
        title="Update HSN Code"
        description="Update the selected HSN code"
      >
        {selectedHsn && (
          <HsnCodeForm
            initialData={{
              code: selectedHsn.code,
              description: selectedHsn.description ?? "",
              gstRateId: selectedHsn.gstRateId ?? "",
            }}
            isEditing
            isLoading={updateMutation.isPending}
            submitLabel="Update HSN Code"
            onSubmit={async (formData) => {
              try {
                await updateMutation.mutateAsync({
                  uuid: selectedHsn.id,
                  data: {
                    code: formData.code,
                    description: formData.description || null,
                    gstRateId: formData.gstRateId,
                  },
                });
                toast.success("HSN Code updated", `HSN Code "${formData.code}" was saved successfully.`);
                setIsEditOpen(false);
                setSelectedHsn(null);
                refetch();
              } catch (err: any) {
                toast.error("Failed to update HSN code", err?.message || "Please try again.");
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
              toast.success("HSN Code deleted", "The HSN code was removed successfully.");
              setDeleteId(null);
            } catch (err: any) {
              toast.error("Failed to delete HSN code", err?.message || "Please try again.");
            }
          }
        }}
        title="Delete HSN Code"
        description="Are you sure you want to delete this HSN code? This action cannot be undone."
        confirmText="Delete"
        variant="destructive"
        isLoading={deleteMutation.isPending}
      />
    </div>
  );
}