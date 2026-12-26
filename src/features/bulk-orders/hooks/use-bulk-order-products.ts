"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  checkBulkOrderAvailability,
  searchBulkOrderProducts,
} from "../api/bulk-order.api";

export function useBulkOrderProducts(search: string, enabled = true) {
  return useQuery({
    queryKey: ["bulk-order", "products", search],
    queryFn: () => searchBulkOrderProducts(search),
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 60 * 1000,
  });
}

export function useBulkOrderAvailability(
  variantUnitPriceId: string | null,
  quantity: number
) {
  const validQty = Number.isInteger(quantity) && quantity >= 1 ? quantity : 0;

  return useQuery({
    queryKey: ["bulk-order", "availability", variantUnitPriceId, validQty],
    queryFn: () => checkBulkOrderAvailability(variantUnitPriceId!, validQty),
    enabled: Boolean(variantUnitPriceId) && validQty >= 1,
    staleTime: 15 * 1000,
  });
}
