"use client";

import * as React from "react";
import {
  useReactTable,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  flexRender,
  type ColumnDef,
  type SortingState,
  type ColumnFiltersState,
  type VisibilityState,
} from "@tanstack/react-table";
import { ChevronLeft, ChevronRight, ChevronsUpDown, ChevronUp, ChevronDown, Download } from "lucide-react";
import { usePathname } from "next/navigation";
import { exportTableToCsv } from "@/lib/export-csv";
import { cn } from "@/lib/utils";

import { SearchInput } from "@/components/ui/search-input";
import { Select } from "@/components/ui/select";

interface DataTableProps<TData, TValue> {
  columns: ColumnDef<TData, TValue>[];
  data: TData[];
  searchKey?: string;
  searchPlaceholder?: string;
  pageSize?: number;
  pageSizeOptions?: number[];
  onPageSizeChange?: (pageSize: number) => void;
  page?: number;
  totalPages?: number;
  totalItems?: number;
  onPageChange?: (page: number) => void;
  className?: string;
  tableClassName?: string;
  emptyMessage?: string;
  /** Show the CSV export button (default true). */
  exportable?: boolean;
  /** Base file name for the export; defaults to the current admin route segment. */
  exportFileName?: string;
  /** Custom export handler; when provided, overrides the default exportTableToCsv behavior. */
  onExport?: () => void | Promise<void>;
  /** Indicates whether custom export is currently running. */
  isExporting?: boolean;
  /** Enable row selection checkboxes for bulk actions. */
  selectable?: boolean;
  /** Stable row identifier used when `selectable` is enabled. */
  getRowId?: (row: TData, index: number) => string;
  /** Controlled selected row IDs. */
  selectedIds?: string[];
  /** Callback invoked when selected row IDs change. */
  onSelectedIdsChange?: (ids: string[]) => void;
}

function DataTable<TData, TValue>({
  columns,
  data,
  searchKey,
  searchPlaceholder = "Search...",
  pageSize: controlledPageSize,
  pageSizeOptions = [10, 20, 30, 50],
  onPageSizeChange,
  page,
  totalPages,
  totalItems,
  onPageChange,
  className,
  tableClassName,
  emptyMessage = "No results found.",
  exportable = false,
  exportFileName,
  onExport,
  isExporting = false,
  selectable = false,
  getRowId,
  selectedIds,
  onSelectedIdsChange,
}: DataTableProps<TData, TValue>) {
  const [internalPageSize, setInternalPageSize] = React.useState<number>(
    controlledPageSize ?? 10
  );
  const [internalPage, setInternalPage] = React.useState<number>(page ?? 1);

  const effectivePageSize = internalPageSize;
  const effectivePage = page ?? internalPage;

  React.useEffect(() => {
    if (controlledPageSize !== undefined) {
      setInternalPageSize(controlledPageSize);
    }
  }, [controlledPageSize]);

  React.useEffect(() => {
    if (page !== undefined) {
      setInternalPage(page);
    }
  }, [page]);

  const handlePageSizeChange = (newSize: number) => {
    setInternalPageSize(newSize);
    setInternalPage(1);
    onPageSizeChange?.(newSize);
    onPageChange?.(1);
  };

  const handlePageChange = (newPage: number) => {
    setInternalPage(newPage);
    onPageChange?.(newPage);
  };

  const [sorting, setSorting] = React.useState<SortingState>([]);
  const [columnFilters, setColumnFilters] = React.useState<ColumnFiltersState>([]);
  const [columnVisibility, setColumnVisibility] = React.useState<VisibilityState>({});
  const [rowSelection, setRowSelection] = React.useState({});
  const [globalFilter, setGlobalFilter] = React.useState("");

  const isServerSide = totalItems !== undefined || onPageChange !== undefined;
  const paginatedData = React.useMemo(() => {
    if (isServerSide || data.length <= effectivePageSize) {
      return data;
    }
    const startIndex = (effectivePage - 1) * effectivePageSize;
    return data.slice(startIndex, startIndex + effectivePageSize);
  }, [data, isServerSide, effectivePage, effectivePageSize]);

  const effectiveRowSelection = React.useMemo(() => {
    if (!selectedIds) return rowSelection;
    const map: Record<string, boolean> = {};
    for (const id of selectedIds) map[id] = true;
    return map;
  }, [selectedIds, rowSelection]);

  const effectiveColumns = React.useMemo<ColumnDef<TData, TValue>[]>(() => {
    if (!selectable) return columns;
    const selectCol: ColumnDef<TData, TValue> = {
      id: "__select__",
      enableSorting: false,
      enableHiding: false,
      meta: {
        align: "center",
        headerClassName: "w-11 px-2 sm:px-3",
        cellClassName: "w-11 px-2 sm:px-3",
      },
      header: ({ table: t }) => (
        <div className="flex items-center justify-center" onClick={(e) => e.stopPropagation()}>
          <input
            type="checkbox"
            aria-label="Select all rows on this page"
            checked={t.getIsAllPageRowsSelected()}
            ref={(el) => {
              if (el) el.indeterminate = t.getIsSomePageRowsSelected() && !t.getIsAllPageRowsSelected();
            }}
            onChange={t.getToggleAllPageRowsSelectedHandler()}
            className="h-4 w-4 rounded border-stone-500 accent-[#D4AF37] cursor-pointer"
          />
        </div>
      ),
      cell: ({ row }) => (
        <div className="flex items-center justify-center" onClick={(e) => e.stopPropagation()}>
          <input
            type="checkbox"
            aria-label="Select row"
            checked={row.getIsSelected()}
            disabled={!row.getCanSelect()}
            onChange={row.getToggleSelectedHandler()}
            className="h-4 w-4 rounded border-neutral-300 accent-stone-900 cursor-pointer"
          />
        </div>
      ),
    };
    return [selectCol, ...columns];
  }, [selectable, columns]);

  const table = useReactTable({
    data: paginatedData,
    columns: effectiveColumns,
    ...(getRowId ? { getRowId } : {}),
    enableRowSelection: selectable,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    onColumnVisibilityChange: setColumnVisibility,
    onRowSelectionChange: (updater) => {
      const next = typeof updater === "function" ? updater(effectiveRowSelection) : updater;
      if (onSelectedIdsChange) {
        onSelectedIdsChange(Object.keys(next).filter((k) => next[k]));
      } else {
        setRowSelection(next);
      }
    },
    onGlobalFilterChange: setGlobalFilter,

    state: {
      sorting,
      columnFilters,
      columnVisibility,
      rowSelection: effectiveRowSelection,
      globalFilter,
    },
  });

  const pathname = usePathname();
  const handleExport = () => {
    if (onExport) {
      onExport();
      return;
    }
    exportTableToCsv(
      table,
      exportFileName ?? (pathname?.split("/").filter(Boolean).pop() || "export")
    );
  };

  const computedTotalItems = totalItems !== undefined ? totalItems : data.length;
  const computedTotalPages =
    totalPages !== undefined && totalPages > 0
      ? totalPages
      : Math.max(1, Math.ceil(computedTotalItems / effectivePageSize));

  const startEntry =
    computedTotalItems > 0 ? (effectivePage - 1) * effectivePageSize + 1 : 0;

  const endEntry =
    computedTotalItems > 0
      ? Math.min(effectivePage * effectivePageSize, computedTotalItems)
      : 0;


  return (
      <div className={cn("w-full min-w-0 max-w-full flex-1 min-h-[340px] flex flex-col justify-between rounded-xl sm:rounded-2xl overflow-hidden border border-neutral-200/70 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04),0_8px_24px_-8px_rgba(16,24,40,0.08)]", className)}>
        {(searchKey || exportable) && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-2.5 sm:p-3 pb-3 sm:pb-4 flex-shrink-0">
              {searchKey ? (
                <SearchInput
                  placeholder={searchPlaceholder}
                  defaultValue={(table.getColumn(searchKey)?.getFilterValue() as string) ?? ""}
                  onSearch={(value) => table.getColumn(searchKey)?.setFilterValue(value)}
                  className="w-full sm:max-w-xs md:max-w-sm"
                />
              ) : (
                <span />
              )}
              {exportable && (
                <button
                  type="button"
                  onClick={handleExport}
                  disabled={isExporting || !table.getRowModel().rows.length}
                  className="self-end sm:self-auto inline-flex items-center gap-1.5 sm:gap-2 rounded-lg sm:rounded-xl border border-neutral-200 bg-white px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-xs sm:text-sm font-medium text-neutral-700 shadow-sm transition-all hover:border-neutral-300 hover:bg-neutral-50 hover:shadow active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Download className={cn("h-3.5 w-3.5 sm:h-4 sm:w-4", isExporting && "animate-spin")} />
                  {isExporting ? "Exporting..." : "Export"}
                  {Object.keys(rowSelection).length > 0 ? ` (${Object.keys(rowSelection).length})` : ""}
                </button>
              )}
            </div>
      )}

            <div className="min-h-0 min-w-0 max-w-full flex-1 overflow-hidden flex flex-col">
              {/* `relative` keeps absolutely positioned cell content (sr-only labels,
            badges) inside this scroller; without it they resolve against the
            page and stretch the document with empty space below the layout. */}
              <div
                tabIndex={0}
                role="region"
                aria-label="Scrollable table content"
                className="relative flex-1 min-h-0 min-w-0 w-full overflow-auto overscroll-x-contain scrollbar-table focus:outline-hidden focus-visible:ring-1 focus-visible:ring-secondary-300"
              >
                  <table className={cn("w-full min-w-full table-auto caption-bottom text-xs sm:text-sm border-separate border-spacing-0", tableClassName)}>
                    <thead>
                      {table.getHeaderGroups().map((headerGroup) => (
                        <tr key={headerGroup.id} className="transition-colors">
                          {headerGroup.headers.map((header) => {
                            const isActions =
                              header.column.id.toLowerCase() === "actions" ||
                              header.id.toLowerCase() === "actions";
                            const meta = header.column.columnDef.meta as
                              | { align?: "left" | "center" | "right"; headerClassName?: string; cellClassName?: string }
                              | undefined;
                            const align = (header.column.columnDef as any).align || meta?.align;
                            const isRight = align === "right";
                            const isCenter = isActions || align === "center";

                            return (
                              <th
                                key={header.id}
                                className={cn(
                                  "group/th h-10 sm:h-12 px-3 sm:px-4 align-middle text-[10px] sm:text-[11px] font-semibold tracking-[0.08em] whitespace-nowrap uppercase bg-stone-900 text-[#D4AF37] border-b border-stone-800 shadow-[0_1px_3px_rgba(28,25,23,0.2)] sticky top-0 z-10",
                                  isRight ? "text-right" : isCenter ? "text-center" : "text-left",
                                  isActions &&
                                  "text-center sticky top-0 right-0 z-30 shadow-[-8px_0_12px_-6px_rgba(28,25,23,0.3)] bg-stone-900 text-[#D4AF37]",
                                  header.column.getCanSort() &&
                                  "cursor-pointer select-none hover:text-[#D4AF37]/80",
                                  meta?.headerClassName
                                )}
                                onClick={header.column.getToggleSortingHandler()}
                              >
                                <div
                                  className={cn(
                                    "flex items-center gap-1",
                                    isRight ? "justify-end" : isCenter ? "justify-center" : ""
                                  )}
                                >
                                  {header.isPlaceholder
                                    ? null
                                    : flexRender(header.column.columnDef.header, header.getContext())}
                                  {header.column.getCanSort() && (
                                    <span className="text-[#D4AF37]/60 transition-colors group-hover/th:text-[#D4AF37]">
                                      {header.column.getIsSorted() === "asc" ? (
                                <ChevronUp className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                                      ) : header.column.getIsSorted() === "desc" ? (
                                <ChevronDown className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                                      ) : (
                                <ChevronsUpDown className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                                      )}
                                    </span>
                                  )}
                                </div>
                              </th>
                            );
                          })}
                        </tr>
                      ))}
                    </thead>
                    <tbody>
                      {table.getRowModel().rows?.length ? (
                        table.getRowModel().rows.map((row) => (
                          <tr
                            key={row.id}
                            data-state={row.getIsSelected() && "selected"}
                            className="group transition-colors hover:bg-neutral-50/80 data-[state=selected]:bg-neutral-50"
                          >
                            {row.getVisibleCells().map((cell) => {
                              const isActions =
                                cell.column.id.toLowerCase() === "actions" ||
                                cell.id.toLowerCase().includes("actions");
                              const meta = cell.column.columnDef.meta as
                                | { align?: "left" | "center" | "right"; headerClassName?: string; cellClassName?: string }
                                | undefined;
                              const align = (cell.column.columnDef as any).align || meta?.align;
                              const isRight = align === "right";
                              const isCenter = isActions || align === "center";

                              return (
                                <td
                                  key={cell.id}
                                  className={cn(
                                    "px-3 sm:px-4 py-2.5 sm:py-3.5 align-middle whitespace-nowrap bg-white group-hover:bg-neutral-50 transition-colors border-b border-neutral-100 text-xs sm:text-sm",
                                    isRight ? "text-right" : isCenter ? "text-center" : "text-left",
                                    isActions &&
                                    "text-center [&>div]:justify-center [&>div]:items-center sticky right-0 z-20 shadow-[-8px_0_12px_-6px_rgba(16,24,40,0.06)] bg-white group-hover:bg-neutral-50",
                                    meta?.cellClassName
                                  )}
                                >
                                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                </td>
                              );
                            })}
                          </tr>
                        ))
                      ) : (
                        <tr>
                            <td colSpan={columns.length} className="h-24 text-center text-xs sm:text-sm text-gray-500 bg-white border-b border-neutral-100">
                              {emptyMessage}
                            </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
              </div>
            </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 px-3 sm:px-5 py-2 sm:py-2.5 flex-shrink-0 border-t border-neutral-200/70 bg-neutral-50/95 backdrop-blur sticky bottom-0 z-20 text-xs sm:text-sm">
                  <div className="flex flex-wrap items-center justify-between sm:justify-start gap-2 sm:gap-6 text-xs sm:text-sm text-[var(--color-neutral-500)] w-full sm:w-auto">
                    <p>
                      Showing {startEntry}–{endEntry} of {computedTotalItems} entries
                    </p>
                        <div className="flex items-center gap-1.5 sm:gap-2">
                          <span className="text-[11px] sm:text-xs font-medium text-[var(--color-neutral-600)] whitespace-nowrap">
                            Rows per page:
                          </span>
                            <div className="w-16 sm:w-20">
                              <Select
                                size="sm"
                                value={String(effectivePageSize)}
                                onValueChange={(val) => handlePageSizeChange(Number(val))}
                                onChange={(e) => handlePageSizeChange(Number(e.target.value))}
                                options={pageSizeOptions.map((opt) => ({
                                  value: String(opt),
                                  label: String(opt),
                                }))}
                                searchable={false}
                                portal={true}
                              />
                            </div>
                          </div>
                        </div>
                          <div className="flex items-center justify-center sm:justify-end gap-1 sm:gap-2 w-full sm:w-auto">
                            <button
                              onClick={() => handlePageChange(effectivePage - 1)}
                              disabled={effectivePage <= 1}
                              className={cn(
                                "inline-flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-lg border border-neutral-200",
                                "bg-white text-[var(--color-neutral-700)] shadow-sm transition-all hover:border-neutral-300 hover:bg-neutral-50 active:scale-95",
                                "disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none"
                              )}
                              aria-label="Previous page"
                            >
                              <ChevronLeft className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                            </button>
                              <span className="rounded-lg bg-white px-2 sm:px-3 py-1 text-xs sm:text-sm font-semibold tabular-nums text-[var(--color-neutral-700)] border border-neutral-200/70">
                                {effectivePage} / {computedTotalPages}
                              </span>
                              <button
                                onClick={() => handlePageChange(effectivePage + 1)}
                                disabled={effectivePage >= computedTotalPages}
                                className={cn(
                                  "inline-flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-lg border border-neutral-200",
                                  "bg-white text-[var(--color-neutral-700)] shadow-sm transition-all hover:border-neutral-300 hover:bg-neutral-50 active:scale-95",
                                  "disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none"
                                )}
                                aria-label="Next page"
                              >
                                <ChevronRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                              </button>
                          </div>
                        </div>
                    </div>
                    );
}

                    export {DataTable};
                    export type {DataTableProps};
