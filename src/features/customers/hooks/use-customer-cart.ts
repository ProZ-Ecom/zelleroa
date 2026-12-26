"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import {
  customerCartApi,
  type AddCartItemPayload,
} from "../api/customer-cart.api";

export const CUSTOMER_CART_QUERY_KEY = ["customer", "cart"] as const;

export function useCustomerCart(options?: { enabled?: boolean }) {
  const { status } = useSession();

  // Cart works for guests too (guest-session cookie), so the only reason to
  // hold off is the session hook itself still resolving.
  return useQuery({
    queryKey: CUSTOMER_CART_QUERY_KEY,
    queryFn: () => customerCartApi.getCart(),
    staleTime: 1000 * 30, // 30 seconds
    enabled: status !== "loading" && (options?.enabled ?? true),
  });
}

export function useCustomerCartCount(options?: { enabled?: boolean }) {
  const { status } = useSession();

  return useQuery({
    queryKey: [...CUSTOMER_CART_QUERY_KEY, "count"],
    queryFn: () => customerCartApi.getCartCount(),
    staleTime: 0,
    enabled: status !== "loading" && (options?.enabled ?? true),
    retry: (failureCount, error: any) => {
      if (error?.status === 401 || error?.statusCode === 401) return false;
      return failureCount < 2;
    },
  });
}

export function useAddToCartMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: AddCartItemPayload) =>
      customerCartApi.addItem(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: CUSTOMER_CART_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ["cart"] });
      queryClient.invalidateQueries({ queryKey: ["customer", "wishlist"] });
      queryClient.invalidateQueries({ queryKey: ["wishlist"] });
    },
  });
}

export function useUpdateCartQuantityMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      variantUuid,
      quantity,
    }: {
      variantUuid: string;
      quantity: number;
    }) => customerCartApi.updateQuantity(variantUuid, quantity),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: CUSTOMER_CART_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ["cart"] });
    },
  });
}

export function useRemoveCartItemMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (variantUuid: string) =>
      customerCartApi.removeItem(variantUuid),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: CUSTOMER_CART_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ["cart"] });
    },
  });
}

export function useMoveCartItemToWishlistMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (variantUuid: string) =>
      customerCartApi.moveToWishlist(variantUuid),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: CUSTOMER_CART_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ["cart"] });
      queryClient.invalidateQueries({ queryKey: ["customer", "wishlist"] });
      queryClient.invalidateQueries({ queryKey: ["wishlist"] });
    },
  });
}

export function useClearCartMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => customerCartApi.clearCart(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: CUSTOMER_CART_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ["cart"] });
    },
  });
}
