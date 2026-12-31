"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  adminBulkOrderKeys,
  adminOrderKeys,
  orderKeys,
} from "@/lib/api/query-keys";
import { toast } from "@/components/ui/Toast";
import {
  acceptBulkOrder,
  updateBulkOrderStatus,
} from "../api/admin-bulk-order.api";
import type {
  BulkOrderEnquiryResponse,
  BulkOrderEnquiryStatus,
} from "../types";
import type { AcceptBulkOrderInput } from "../validations/bulk-order.schema";

export interface UpdateBulkOrderStatusVariables {
  uuid: string;
  status: BulkOrderEnquiryStatus;
  comment?: string;
}

export interface AcceptBulkOrderVariables {
  uuid: string;
  input: AcceptBulkOrderInput;
}

export function useUpdateBulkOrderStatus() {
  const queryClient = useQueryClient();

  return useMutation<
    BulkOrderEnquiryResponse,
    Error,
    UpdateBulkOrderStatusVariables
  >({
    mutationFn: ({ uuid, status, comment }) =>
      updateBulkOrderStatus(uuid, status, comment),
    onSuccess: (data, variables) => {
      queryClient.invalidateQueries({ queryKey: adminBulkOrderKeys.all });
      queryClient.invalidateQueries({
        queryKey: adminBulkOrderKeys.detail(variables.uuid),
      });

      const statusLabels: Record<BulkOrderEnquiryStatus, string> = {
        new: "Marked as New",
        contacted: "Marked as Contacted",
        accepted: "Accepted",
        closed: "Marked as Closed",
      };

      toast.success(
        "Status Updated",
        `Bulk order enquiry from "${data.name}" has been ${statusLabels[variables.status].toLowerCase()}.`
      );
    },
    onError: (error) => {
      toast.error(
        "Update Failed",
        error.message || "Failed to update bulk order enquiry status."
      );
    },
  });
}

export function useAcceptBulkOrder() {
  const queryClient = useQueryClient();

  return useMutation<BulkOrderEnquiryResponse, Error, AcceptBulkOrderVariables>(
    {
      mutationFn: ({ uuid, input }) => acceptBulkOrder(uuid, input),
      onSuccess: (data, variables) => {
        queryClient.invalidateQueries({ queryKey: adminBulkOrderKeys.all });
        queryClient.invalidateQueries({
          queryKey: adminBulkOrderKeys.detail(variables.uuid),
        });
        queryClient.invalidateQueries({ queryKey: ["bulk-order"] });
        queryClient.invalidateQueries({ queryKey: adminOrderKeys.all });
        queryClient.invalidateQueries({ queryKey: orderKeys.all });
        queryClient.invalidateQueries({ queryKey: ["inventory"] });

        const orderNo = data.convertedOrder?.orderNumber;
        toast.success(
          "Bulk Order Accepted",
          orderNo
            ? `Order ${orderNo} created and inventory stock updated.`
            : "Bulk order accepted and inventory stock updated."
        );
      },
      onError: (error) => {
        toast.error(
          "Acceptance Failed",
          error.message || "Could not accept bulk order enquiry."
        );
      },
    }
  );
}
