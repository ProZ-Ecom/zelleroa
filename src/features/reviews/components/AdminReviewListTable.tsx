"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ColumnDef } from "@tanstack/react-table";
import {
  Eye,
  Trash2,
  Star,
  User,
  RefreshCw,
  Calendar,
  Image as ImageIcon,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import { DataTable } from "@/components/admin/data-table/DataTable";
import { LoadingState } from "@/components/ui/loading-state";
import { ErrorState } from "@/components/ui/error-state";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { SearchInput } from "@/components/ui/search-input";
import { ExportButton } from "@/components/common/export-button";
import { ClearFiltersButton } from "@/components/common/clear-filters-button";
import { exportDataToCsv } from "@/lib/export-csv";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { BulkActionBar } from "@/components/admin/BulkActionBar";
import { useCatalogDelete } from "@/features/catalog/hooks/use-catalog-delete";
import { formatDateTime } from "@/lib/utils";
import { ReviewRatingStars } from "./ReviewRatingStars";
import { ReviewStatusBadge } from "./ReviewStatusBadge";
import { ReviewStatusTabs, type ReviewStatusTab } from "./ReviewStatusTabs";
import { AdminReviewDetailModal } from "./AdminReviewDetailModal";
import {
  useAdminReviews,
  useUpdateReviewStatus,
  useDeleteAdminReview,
} from "../hooks/use-admin-reviews";
import type { ReviewResponse } from "../types/review.types";

interface AdminReviewListTableProps {
  initialStatus?: "all" | "approved" | "unapproved";
  initialProductId?: string;
  initialVariantId?: string;
}

export function AdminReviewListTable({
  initialStatus = "all",
  initialProductId,
  initialVariantId,
}: AdminReviewListTableProps) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "approved" | "unapproved">(
    initialStatus
  );
  const [ratingFilter, setRatingFilter] = useState<number | undefined>(undefined);
  const [sortBy, setSortBy] = useState<string>("createdAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");

  // Selected review for modal details & delete modal
  const [selectedReview, setSelectedReview] = useState<ReviewResponse | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);

  const del = useCatalogDelete({
    endpoint: "/api/admin/reviews/bulk-delete",
    itemLabel: "Review",
    pluralLabel: "Reviews",
    onDeleted: (deletedCount) => {
      if (reviews.length <= deletedCount && page > 1) {
        setPage(page - 1);
      }
      refetch();
    },
  });

  // Map tab filter to backend isApproved boolean
  const isApprovedQuery =
    statusFilter === "all" ? undefined : statusFilter === "approved";

  const { data, isLoading, error, refetch, isFetching } = useAdminReviews({
    page,
    limit: pageSize,
    search: search.trim() || undefined,
    isApproved: isApprovedQuery,
    rating: ratingFilter,
    productId: initialProductId,
    variantId: initialVariantId,
    sortBy,
    sortOrder,
  });

  const updateStatusMutation = useUpdateReviewStatus();
  const deleteMutation = useDeleteAdminReview();

  const reviews = data?.data ?? [];
  const meta = data?.meta;

  const handleTabChange = (tabId: "all" | "approved" | "unapproved") => {
    setStatusFilter(tabId);
    setPage(1);
  };

  const hasActiveFilters =
    search.trim() !== "" ||
    ratingFilter !== undefined ||
    statusFilter !== "all" ||
    sortBy !== "createdAt" ||
    sortOrder !== "desc";

  const handleClearFilters = () => {
    setSearch("");
    setRatingFilter(undefined);
    setStatusFilter("all");
    setSortBy("createdAt");
    setSortOrder("desc");
    setPage(1);
  };

  const handleRatingChange = (newRating: string) => {
    setRatingFilter(newRating === "all" ? undefined : Number(newRating));
    setPage(1);
  };

  const handleSortChange = (newSort: string) => {
    if (newSort === "createdAt_desc") {
      setSortBy("createdAt");
      setSortOrder("desc");
    } else if (newSort === "createdAt_asc") {
      setSortBy("createdAt");
      setSortOrder("asc");
    } else if (newSort === "rating_desc") {
      setSortBy("rating");
      setSortOrder("desc");
    } else if (newSort === "rating_asc") {
      setSortBy("rating");
      setSortOrder("asc");
    }
    setPage(1);
  };

  const handleQuickStatusToggle = async (review: ReviewResponse, isApproved: boolean) => {
    await updateStatusMutation.mutateAsync({
      reviewId: review.id,
      isApproved,
    });
  };

  const tabs: ReviewStatusTab[] = [
    { id: "all", label: "All Reviews" },
    { id: "approved", label: "Approved" },
    { id: "unapproved", label: "Pending / Unapproved" },
  ];

  const columns: ColumnDef<ReviewResponse, unknown>[] = [
    {
      accessorKey: "customer",
      header: "Customer",
      cell: ({ row }) => {
        const review = row.original;
        const customer = review.customer;

        return (
          <div className="flex items-center gap-2.5 min-w-[170px]">
            <div className="w-8 h-8 rounded-full bg-cream-200 border border-cream-border relative overflow-hidden flex items-center justify-center text-neutral-400 shrink-0">
              {customer?.avatar ? (
                <Image
                  src={customer.avatar}
                  alt={customer.name || "Customer"}
                  fill
                  className="object-cover"
                />
              ) : (
                <User className="w-4 h-4 text-neutral-400" />
              )}
            </div>
            <div className="min-w-0">
              <div className="font-semibold text-xs text-neutral-900 truncate">
                {customer?.name || "Verified Customer"}
              </div>
              <div className="text-[11px] text-neutral-400 flex items-center gap-1">
                <Calendar className="w-3 h-3" />
                <span>
                  {review.createdAt
                    ? new Date(review.createdAt).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })
                    : "—"}
                </span>
              </div>
            </div>
          </div>
        );
      },
    },
    {
      accessorKey: "product",
      header: "Product / Variant",
      cell: ({ row }) => {
        const review = row.original;
        const product = review.product;
        const variant = review.variant;

        return (
          <div className="min-w-[190px] space-y-1">
            <div className="font-semibold text-xs text-neutral-900 hover:text-secondary-600 truncate">
              {product?.name || "Product"}
            </div>
            {variant && (
              <div className="flex items-center gap-1.5 text-[11px] text-neutral-500">
                <span className="font-mono bg-cream-200 px-1.5 py-0.5 rounded border border-cream-border-subtle text-[10px] text-neutral-700">
                  {variant.sku}
                </span>
                {variant.name && (
                  <span className="truncate max-w-[120px]">{variant.name}</span>
                )}
              </div>
            )}
          </div>
        );
      },
    },
    {
      accessorKey: "rating",
      header: "Rating & Feedback",
      cell: ({ row }) => {
        const review = row.original;
        const hasImages = Array.isArray(review.images) && review.images.length > 0;
        const comment = review.comment?.trim() || "";
        const MAX_COMMENT_LENGTH = 50;
        const isLong = comment.length > MAX_COMMENT_LENGTH;
        const displayComment = isLong
          ? `${comment.slice(0, MAX_COMMENT_LENGTH).trimEnd()}...`
          : comment;

        return (
          <div className="min-w-[200px] max-w-[320px] space-y-1 py-1">
            <div className="flex items-center gap-2">
              <ReviewRatingStars rating={review.rating} size="xs" />
              {hasImages && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-cream-200 text-neutral-600 text-[10px] font-medium border border-cream-border">
                  <ImageIcon className="w-2.5 h-2.5" />
                  <span>{review.images.length}</span>
                </span>
              )}
            </div>

            {review.title && (
              <div
                className="text-xs font-bold text-neutral-900 truncate"
                title={review.title}
              >
                {review.title}
              </div>
            )}

            <div
              className="text-xs text-neutral-600 truncate leading-relaxed"
              title={review.comment || undefined}
            >
              {displayComment ? (
                <span>{displayComment}</span>
              ) : (
                <span className="italic text-neutral-400">No review text</span>
              )}
            </div>
          </div>
        );
      },
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => {
        const review = row.original;
        return <ReviewStatusBadge isApproved={Boolean(review.isApproved)} size="sm" />;
      },
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => {
        const review = row.original;
        const isActionLoading =
          (updateStatusMutation.isPending &&
            updateStatusMutation.variables?.reviewId === review.id) ||
          (deleteMutation.isPending &&
            deleteMutation.variables === review.id);

        return (
          <div className="flex items-center justify-center gap-1.5">
            {/* Quick Toggle Approve / Unapprove Button */}
            {review.isApproved ? (
              <button
                type="button"
                onClick={() => handleQuickStatusToggle(review, false)}
                disabled={isActionLoading}
                className="w-7 h-7 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                title="Unapprove review"
              >
                <XCircle className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleQuickStatusToggle(review, true)}
                disabled={isActionLoading}
                className="w-7 h-7 rounded-lg border border-success-200 bg-success-50 hover:bg-success-100 text-success-700 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                title="Approve review"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
              </button>
            )}

            {/* View Full Details Button */}
            <button
              type="button"
              onClick={() => {
                setSelectedReview(review);
                setIsDetailModalOpen(true);
              }}
              className="w-7 h-7 rounded-lg border border-cream-border bg-white hover:bg-secondary-50 text-neutral-700 hover:text-secondary-600 flex items-center justify-center transition-colors cursor-pointer"
              title="View full review details"
            >
              <Eye className="w-3.5 h-3.5" />
            </button>

            {/* Delete Review Button */}
            <button
              type="button"
              onClick={() => del.openSingleDelete(review.id, review.product?.name || "this product")}
              disabled={isActionLoading}
              className="w-7 h-7 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-600 hover:text-red-700 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
              title="Delete review"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      },
    },
  ];

  return (
    <div className="flex flex-1 h-full min-h-0 w-full min-w-0 flex-col bg-[var(--color-background)] rounded-2xl">
      {/* Top Filter and Controls Bar */}
      <div className="flex-shrink-0 mb-4 flex flex-col gap-3">
        {/* Row 1: Filters on the left, Export & Refresh right-aligned */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
            {/* Search Input */}
            <SearchInput
              value={search}
              onSearch={(val) => {
                setSearch(val);
                setPage(1);
              }}
              placeholder="Search by customer, text..."
              className="w-full sm:w-56 md:w-64"
            />

            <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center sm:gap-2.5">
              {/* Rating Dropdown Filter */}
              <Select
                value={ratingFilter === undefined ? "all" : String(ratingFilter)}
                onValueChange={(val) => handleRatingChange(val)}
                searchable={false}
                options={[
                  { value: "all", label: "All Stars" },
                  { value: "5", label: "⭐⭐⭐⭐⭐ (5 Stars)" },
                  { value: "4", label: "⭐⭐⭐⭐ (4 Stars)" },
                  { value: "3", label: "⭐⭐⭐ (3 Stars)" },
                  { value: "2", label: "⭐⭐ (2 Stars)" },
                  { value: "1", label: "⭐ (1 Star)" },
                ]}
                aria-label="Filter by rating"
                className="w-full sm:w-40"
              />

              {/* Sort Dropdown */}
              <Select
                value={`${sortBy}_${sortOrder}`}
                onValueChange={(val) => handleSortChange(val)}
                searchable={false}
                options={[
                  { value: "createdAt_desc", label: "Newest First" },
                  { value: "createdAt_asc", label: "Oldest First" },
                  { value: "rating_desc", label: "Highest Rating" },
                  { value: "rating_asc", label: "Lowest Rating" },
                ]}
                aria-label="Sort reviews"
                className="w-full sm:w-40"
              />
            </div>

            {hasActiveFilters && (
              <ClearFiltersButton
                onClick={handleClearFilters}
                className="h-9 sm:h-10 md:h-11"
              />
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
            <ExportButton
              onClick={() =>
                exportDataToCsv(
                  reviews.map((r) => ({
                    Customer: r.customer?.name || "Verified Customer",
                    Product: r.product?.name || "Product",
                    SKU: r.variant?.sku || "",
                    Rating: r.rating,
                    Title: r.title || "",
                    Comment: r.comment || "",
                    Status: r.isApproved ? "Approved" : "Unapproved",
                    Date: r.createdAt ? new Date(r.createdAt).toLocaleDateString("en-IN") : "",
                  })),
                  "reviews"
                )
              }
              disabled={reviews.length === 0}
            />

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              disabled={isFetching}
              className="gap-1.5 text-xs h-9 sm:h-10 md:h-11 rounded-lg sm:rounded-xl px-3 shrink-0 cursor-pointer"
              title="Refresh review list"
              aria-label="Refresh review list"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`}
              />
              Refresh
            </Button>
          </div>
        </div>

        {/* Row 2: Status Tabs */}
        <div className="flex items-center">
          <div className="w-full sm:w-auto overflow-x-auto scrollbar-none">
            <ReviewStatusTabs
              tabs={tabs}
              activeTab={statusFilter}
              onChange={handleTabChange}
              className="w-max min-w-full sm:min-w-0"
            />
          </div>
        </div>
      </div>

      {/* Main Table Container */}
      <div className="flex-1 min-h-[420px] w-full rounded-2xl overflow-hidden flex flex-col bg-white border border-cream-border shadow-2xs">
        {isLoading ? (
          <div className="flex-1 flex items-center justify-center p-12">
            <LoadingState text="Loading reviews..." />
          </div>
        ) : error ? (
          <div className="flex-1 flex items-center justify-center p-12">
            <ErrorState
              title="Failed to load reviews"
              message={(error as Error)?.message || "Please check your network and try again"}
              onRetry={() => refetch()}
            />
          </div>
        ) : (
          <>
            <div className="px-4 pt-3">
              <BulkActionBar
                selectedCount={del.selectedIds.length}
                onClear={del.clearSelection}
                onDelete={del.openBulkDelete}
                isDeleting={del.isDeleting}
              />
            </div>
            <DataTable
              columns={columns}
              data={reviews}
              selectable
              getRowId={(r) => r.id}
              selectedIds={del.selectedIds}
              onSelectedIdsChange={del.setSelectedIds}
            page={meta?.page ?? page}
            pageSize={meta?.limit ?? pageSize}
            totalItems={meta?.total ?? reviews.length}
            totalPages={meta?.totalPages ?? (Math.ceil(reviews.length / pageSize) || 1)}
            onPageChange={(newPage) => setPage(newPage)}
            onPageSizeChange={(newSize) => {
              setPageSize(newSize);
              setPage(1);
            }}
            emptyMessage={
              hasActiveFilters
                ? "No reviews match your current search or filter criteria."
                : "No customer reviews have been submitted yet."
            }
            className="bg-white border-0"
          />
          </>
        )}
      </div>

      {/* Review Details Modal */}
      {selectedReview && (
        <AdminReviewDetailModal
          reviewId={selectedReview.id}
          initialReview={selectedReview}
          open={isDetailModalOpen}
          onClose={() => {
            setIsDetailModalOpen(false);
            setSelectedReview(null);
          }}
          onDeleted={() => {
            refetch();
          }}
        />
      )}

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog {...del.confirmProps} />
    </div>
  );
}
