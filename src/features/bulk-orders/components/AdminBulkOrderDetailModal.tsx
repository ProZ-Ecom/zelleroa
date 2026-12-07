"use client";

import * as React from "react";
import Link from "next/link";
import {
  Mail,
  Phone,
  Calendar,
  CheckCircle2,
  Building2,
  Package,
  PackageCheck,
  Hash,
  ExternalLink,
  AlertTriangle,
  Loader2,
  Search,
  ShoppingBag,
  XCircle,
} from "lucide-react";
import { FormModal } from "@/components/common/FormModal";
import { ProductImage } from "@/components/common/ProductImage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { usePincodeLookup } from "@/features/addresses/hooks/use-pincode-lookup";
import { formatPhone } from "@/lib/utils/format-phone";
import { formatPrice } from "@/lib/utils";
import { useCurrentStock } from "@/features/inventory/hooks/use-stock";
import { usePurchaseProducts } from "@/features/purchases/hooks";
import type { PurchaseProductOption } from "@/features/purchases/types";
import {
  useAcceptBulkOrder,
  useAdminBulkOrderDetail,
  useUpdateBulkOrderStatus,
} from "../hooks";
import { validateBulkOrderPhone } from "../validations/bulk-order.schema";
import type { AdminBulkOrderListItem, BulkOrderEnquiryStatus } from "../types";

interface AdminBulkOrderDetailModalProps {
  enquiry: AdminBulkOrderListItem | null;
  open: boolean;
  onClose: () => void;
}

function stripPhonePrefix(raw?: string | null): string {
  const digits = (raw ?? "").replace(/\D/g, "");
  if (digits.length > 10 && digits.startsWith("91")) {
    return digits.slice(2, 12);
  }
  return digits.slice(0, 10);
}

function getStatusBadge(status: BulkOrderEnquiryStatus) {
  switch (status) {
    case "new":
      return (
        <Badge className="bg-amber-100 text-amber-800 border-amber-200 gap-1 text-xs">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
          New
        </Badge>
      );
    case "contacted":
      return (
        <Badge className="bg-blue-100 text-blue-800 border-blue-200 gap-1 text-xs">
          <CheckCircle2 className="h-3 w-3 text-blue-600" />
          Contacted
        </Badge>
      );
    case "accepted":
      return (
        <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 gap-1 text-xs">
          <PackageCheck className="h-3 w-3 text-emerald-600" />
          Accepted
        </Badge>
      );
    case "closed":
      return (
        <Badge className="bg-neutral-100 text-neutral-700 border-neutral-200 gap-1 text-xs">
          <XCircle className="h-3 w-3 text-neutral-500" />
          Closed
        </Badge>
      );
    default:
      return <Badge variant="secondary">{status}</Badge>;
  }
}

const fieldCls =
  "w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-hidden focus:border-secondary-600 focus:ring-2 focus:ring-secondary-600/20";

function AdminBulkOrderDetailContent({
  enquiry,
  open,
  onClose,
}: {
  enquiry: AdminBulkOrderListItem;
  open: boolean;
  onClose: () => void;
}) {
  const { data: detailData } = useAdminBulkOrderDetail(open ? enquiry.id : null);

  const { mutate: updateStatus, isPending: isUpdatingStatus } =
    useUpdateBulkOrderStatus();

  const { mutate: acceptOrder, isPending: isAcceptingOrder } =
    useAcceptBulkOrder();

  const item = detailData || enquiry;

  const [comment, setComment] = React.useState<string | null>(null);
  const [showAcceptForm, setShowAcceptForm] = React.useState(false);

  // Fallback SKU selection when an older enquiry has no linked variantUnitPriceId
  const [fallbackSearch, setFallbackSearch] = React.useState("");
  const [showFallbackDropdown, setShowFallbackDropdown] = React.useState(false);
  const [selectedFallback, setSelectedFallback] =
    React.useState<PurchaseProductOption | null>(null);

  const { data: fallbackOptions = [], isFetching: isSearchingFallback } =
    usePurchaseProducts(fallbackSearch);
  const { data: fallbackStockResp } = useCurrentStock({
    variantUnitPriceId: selectedFallback?.variantUnitPriceId ?? undefined,
    limit: 1,
  });
  const fallbackStockRow = selectedFallback
    ? fallbackStockResp?.data?.[0]
    : undefined;

  // Acceptance inputs (null values fall back cleanly to fresh item defaults)
  const [approvedQty, setApprovedQty] = React.useState<string | null>(null);
  const [unitPrice, setUnitPrice] = React.useState<string | null>(null);
  const [discountAmount, setDiscountAmount] = React.useState("0");
  const [shippingCharge, setShippingCharge] = React.useState("0");
  const [paymentStatus, setPaymentStatus] = React.useState<"pending" | "paid">(
    "pending"
  );
  const [paymentReference, setPaymentReference] = React.useState("");
  const [recipientName, setRecipientName] = React.useState(enquiry.name ?? "");
  const [recipientPhone, setRecipientPhone] = React.useState(
    stripPhonePrefix(enquiry.phone)
  );
  const [addressLine1, setAddressLine1] = React.useState("");
  const [addressLine2, setAddressLine2] = React.useState("");
  const [city, setCity] = React.useState("");
  const [stateName, setStateName] = React.useState("");
  const [pincode, setPincode] = React.useState("");
  const [selectedArea, setSelectedArea] = React.useState("");
  const [acceptError, setAcceptError] = React.useState<string | null>(null);

  const {
    isLoading: isPincodeLoading,
    lookupError: pincodeLookupError,
    postOffices,
    triggerLookup: triggerPincodeLookup,
    resetLookup: resetPincodeLookup,
  } = usePincodeLookup();

  const handlePincodeChange = (rawValue: string) => {
    const cleanPin = rawValue.replace(/\D/g, "").slice(0, 6);
    setPincode(cleanPin);
    setSelectedArea("");

    if (cleanPin.length !== 6) {
      resetPincodeLookup();
      setCity("");
      setStateName("");
      return;
    }

    void triggerPincodeLookup(cleanPin, {
      onSuccess: ({ city: fetchedCity, state: fetchedState }) => {
        setCity(fetchedCity);
        setStateName(fetchedState);
      },
      onClear: () => {
        setCity("");
        setStateName("");
      },
    });
  };

  const effectiveComment = comment ?? item.adminComment ?? "";
  const effectiveApprovedQty =
    approvedQty ?? String(item.approvedQuantity ?? item.quantity ?? 1);
  const effectiveUnitPrice =
    unitPrice ??
    String(item.quotedUnitPrice ?? item.productInfo?.catalogUnitPrice ?? 0);

  const currentStatus = item.status;
  const isClosed = currentStatus === "closed";
  const isAccepted =
    currentStatus === "accepted" || Boolean(item.convertedOrder);

  const liveStock = item.productInfo
    ? item.productInfo.stock
    : fallbackStockRow
      ? {
          quantityAvailable: fallbackStockRow.available,
          sellable: fallbackStockRow.available,
        }
      : null;

  const parsedApprovedQty = Math.floor(Number(effectiveApprovedQty) || 0);
  const parsedUnitPrice = Number(effectiveUnitPrice);
  const parsedDiscount = Math.max(0, Number(discountAmount) || 0);
  const parsedShipping = Math.max(0, Number(shippingCharge) || 0);

  const hasSelectedSku = Boolean(
    item.productInfo?.id || selectedFallback?.variantUnitPriceId
  );
  const isShortForApproved =
    liveStock !== null &&
    parsedApprovedQty > 0 &&
    parsedApprovedQty > liveStock.quantityAvailable;

  const grossAmount =
    parsedApprovedQty > 0 &&
    Number.isFinite(parsedUnitPrice) &&
    parsedUnitPrice >= 0
      ? parsedApprovedQty * parsedUnitPrice
      : 0;
  const estimatedTotal = Math.max(
    0,
    grossAmount - Math.min(parsedDiscount, grossAmount) + parsedShipping
  );

  const handleSaveComment = () => {
    if (!item.id) return;
    updateStatus({
      uuid: item.id,
      status: currentStatus === "new" ? "contacted" : currentStatus,
      comment: effectiveComment,
    });
  };

  const handleCloseEnquiry = () => {
    if (!item.id) return;
    updateStatus({
      uuid: item.id,
      status: "closed",
      comment: effectiveComment,
    });
  };

  const handleAcceptSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAcceptError(null);

    if (!item.id) return;
    if (!hasSelectedSku) {
      setAcceptError("Please select a catalog product / variant SKU first.");
      return;
    }
    if (!Number.isInteger(parsedApprovedQty) || parsedApprovedQty < 1) {
      setAcceptError("Approved quantity must be a whole number of at least 1.");
      return;
    }
    if (!Number.isFinite(parsedUnitPrice) || parsedUnitPrice < 0) {
      setAcceptError("Enter a valid unit price (0 or higher).");
      return;
    }
    if (liveStock && parsedApprovedQty > liveStock.quantityAvailable) {
      setAcceptError(
        `Insufficient available stock (${liveStock.quantityAvailable} ready). Reduce approved quantity to ${liveStock.quantityAvailable} or restock via Purchase Orders.`
      );
      return;
    }
    if (!recipientName.trim()) {
      setAcceptError("Recipient name is required for delivery address.");
      return;
    }
    const phoneErr = validateBulkOrderPhone(recipientPhone);
    if (phoneErr) {
      setAcceptError(`Delivery phone: ${phoneErr}`);
      return;
    }
    if (addressLine1.trim().length < 3) {
      setAcceptError("Enter a complete street address (at least 3 characters).");
      return;
    }
    if (!city.trim() || !stateName.trim()) {
      setAcceptError("Delivery city and state are required.");
      return;
    }
    if (!/^\d{6}$/.test(pincode.trim())) {
      setAcceptError("Enter a valid 6-digit delivery PIN code.");
      return;
    }

    acceptOrder(
      {
        uuid: item.id,
        input: {
          variantUnitPriceId:
            item.productInfo?.id ??
            (selectedFallback
              ? String(selectedFallback.variantUnitPriceId)
              : undefined),
          approvedQuantity: parsedApprovedQty,
          unitPrice: parsedUnitPrice,
          discountAmount: parsedDiscount,
          shippingCharge: parsedShipping,
          paymentStatus,
          paymentReference:
            paymentStatus === "paid" ? paymentReference.trim() : "",
          comment: effectiveComment,
          shippingAddress: {
            fullName: recipientName.trim(),
            phone: recipientPhone.trim(),
            addressLine1: addressLine1.trim(),
            addressLine2: addressLine2.trim(),
            city: city.trim(),
            state: stateName.trim(),
            pincode: pincode.trim(),
          },
        },
      },
      {
        onSuccess: () => {
          setShowAcceptForm(false);
        },
        onError: (err) => {
          setAcceptError(err.message || "Failed to convert enquiry to order.");
        },
      }
    );
  };

  const formattedDate = item.createdAt
    ? new Date(item.createdAt).toLocaleDateString("en-IN", {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-neutral-50 border border-neutral-200">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="h-12 w-12 rounded-full bg-secondary-100 border border-secondary-200 flex items-center justify-center text-secondary-700 font-bold text-lg shrink-0">
            {item.name?.charAt(0)?.toUpperCase() || "C"}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-bold text-neutral-900 text-base leading-tight truncate">
                {item.name}
              </h3>
              {getStatusBadge(currentStatus)}
            </div>
            <div className="flex items-center gap-3 text-xs text-neutral-500 pt-1 flex-wrap">
              <span className="flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-neutral-400" />
                {formattedDate}
              </span>
              <span className="font-mono text-[11px] text-neutral-400">
                ID: {item.id.slice(0, 8)}...
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-sm">
        <div className="p-3.5 rounded-xl border border-neutral-200 bg-white space-y-1">
          <p className="text-xs font-mono font-medium uppercase tracking-wider text-neutral-400 flex items-center gap-1.5">
            <Mail className="h-3.5 w-3.5 text-neutral-400" />
            Email Address
          </p>
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="font-medium text-neutral-900 text-sm break-all">
              {item.email}
            </span>
            <a
              href={`mailto:${item.email}?subject=${encodeURIComponent(
                "Re: Your Bulk Order Enquiry - Zellora"
              )}`}
              className="text-secondary-600 hover:text-secondary-700 p-1 hover:bg-secondary-50 rounded text-xs inline-flex items-center gap-1 font-semibold shrink-0"
              title="Open Mail Client"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>

        <div className="p-3.5 rounded-xl border border-neutral-200 bg-white space-y-1">
          <p className="text-xs font-mono font-medium uppercase tracking-wider text-neutral-400 flex items-center gap-1.5">
            <Phone className="h-3.5 w-3.5 text-neutral-400" />
            Phone Number
          </p>
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="font-medium text-neutral-900 text-sm font-mono">
              {formatPhone(item.phone)}
            </span>
            <a
              href={`tel:${item.phone}`}
              className="text-secondary-600 hover:text-secondary-700 p-1 hover:bg-secondary-50 rounded text-xs inline-flex items-center gap-1 font-semibold shrink-0"
              title="Call Customer"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>

        {item.companyName && (
          <div className="p-3.5 rounded-xl border border-neutral-200 bg-white space-y-1">
            <p className="text-xs font-mono font-medium uppercase tracking-wider text-neutral-400 flex items-center gap-1.5">
              <Building2 className="h-3.5 w-3.5 text-neutral-400" />
              Company / Business
            </p>
            <span className="font-medium text-neutral-900 text-sm">
              {item.companyName}
            </span>
          </div>
        )}

        <div className="p-3.5 rounded-xl border border-neutral-200 bg-white space-y-1">
          <p className="text-xs font-mono font-medium uppercase tracking-wider text-neutral-400 flex items-center gap-1.5">
            <Hash className="h-3.5 w-3.5 text-neutral-400" />
            Quantity Requested
          </p>
          <span className="font-medium text-neutral-900 text-sm">
            {item.quantity} units
          </span>
        </div>
      </div>

      {/* Linked Product & Live Stock Card */}
      <div className="rounded-xl border border-neutral-200 bg-white p-4 sm:p-5 space-y-3.5">
        <div>
          <span className="text-xs font-mono font-semibold uppercase tracking-wider text-neutral-400 flex items-center gap-1.5">
            <Package className="h-3.5 w-3.5 text-neutral-400" />
            Product / Model / Variant &amp; Inventory
          </span>

          {item.productInfo ? (
            <div className="mt-2.5 flex items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-neutral-50/70 p-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-neutral-200 bg-white">
                  <ProductImage
                    src={item.productInfo.imageUrl}
                    alt={item.productInfo.productName}
                    width={44}
                    height={44}
                    fallbackSize="compact"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-neutral-900 truncate">
                    {item.productInfo.label}
                  </p>
                  <p className="text-xs text-neutral-500">
                    SKU:{" "}
                    <span className="font-mono">{item.productInfo.sku}</span> ·
                    Catalog Price:{" "}
                    <span className="font-semibold text-neutral-800">
                      {formatPrice(item.productInfo.catalogUnitPrice)}
                    </span>
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <h4 className="text-base font-bold text-neutral-900 mt-1 leading-snug">
              {item.productInterest || "Not specified"}
            </h4>
          )}
        </div>

        {liveStock && !isAccepted && (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2.5 text-center">
              <div
                className={`rounded-lg border p-2.5 ${
                  item.quantity > liveStock.quantityAvailable
                    ? "bg-red-50 border-red-200"
                    : "bg-emerald-50 border-emerald-200"
                }`}
              >
                <p className="text-[11px] uppercase tracking-wider text-neutral-600">
                  Available Stock
                </p>
                <p
                  className={`text-base font-bold tabular-nums ${
                    item.quantity > liveStock.quantityAvailable
                      ? "text-red-700"
                      : "text-emerald-700"
                  }`}
                >
                  {liveStock.quantityAvailable}
                </p>
              </div>
              <div className="rounded-lg bg-neutral-50 border border-neutral-200/80 p-2.5">
                <p className="text-[11px] uppercase tracking-wider text-neutral-500">
                  Requested Qty
                </p>
                <p className="text-base font-bold tabular-nums text-neutral-900">
                  {item.quantity}
                </p>
              </div>
            </div>

            {item.quantity > liveStock.quantityAvailable && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  Requested <strong>{item.quantity}</strong> units exceeds
                  available stock (<strong>{liveStock.quantityAvailable}</strong>{" "}
                  ready; short by{" "}
                  <strong>{item.quantity - liveStock.quantityAvailable}</strong>
                  ). Reduce Approved Quantity to{" "}
                  <strong>{liveStock.quantityAvailable}</strong> when accepting
                  or add stock via Purchase Orders first.
                </span>
              </div>
            )}
          </div>
        )}

        {item.message && (
          <div className="border-t border-neutral-100 pt-3">
            <span className="text-xs font-mono font-semibold uppercase tracking-wider text-neutral-400">
              Additional Requirements
            </span>
            <div className="mt-2 p-3.5 rounded-xl bg-neutral-50 border border-neutral-200/80 text-sm text-neutral-800 whitespace-pre-wrap leading-relaxed">
              {item.message}
            </div>
          </div>
        )}
      </div>

      {/* Converted Order Summary (once accepted) */}
      {isAccepted && item.convertedOrder && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <ShoppingBag className="h-4 w-4 text-emerald-700" />
              <h4 className="text-sm font-bold text-emerald-950">
                Converted to Order {item.convertedOrder.orderNumber}
              </h4>
            </div>
            <Link
              href="/admin/dashboard/orders/bulk"
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 transition-colors"
            >
              <span>Manage in Sales → Bulk Orders</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <p className="text-emerald-700">Order Status</p>
              <p className="font-semibold text-emerald-950 capitalize">
                {item.convertedOrder.status}
              </p>
            </div>
            <div>
              <p className="text-emerald-700">Payment</p>
              <p className="font-semibold text-emerald-950 capitalize">
                {item.convertedOrder.paymentStatus}
              </p>
            </div>
            <div>
              <p className="text-emerald-700">Approved Qty</p>
              <p className="font-semibold text-emerald-950">
                {item.approvedQuantity ?? item.quantity} units
              </p>
            </div>
            <div>
              <p className="text-emerald-700">Total Amount</p>
              <p className="font-semibold text-emerald-950">
                {formatPrice(item.convertedOrder.totalAmount)}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Accept & Convert to Order Panel */}
      {!isClosed && !isAccepted && showAcceptForm && (
        <form
          onSubmit={handleAcceptSubmit}
          className="rounded-xl border border-secondary-200 bg-secondary-50/40 p-4 sm:p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-neutral-900">
                Accept &amp; Convert to Order
              </h4>
              <p className="text-xs text-neutral-500">
                Creates an order under Sales → Orders and deducts sellable
                inventory stock.
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowAcceptForm(false)}
            >
              Cancel
            </Button>
          </div>

          {!item.productInfo && (
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-neutral-700">
                Link Catalog Variant (SKU) *
              </label>
              {selectedFallback ? (
                <div className="flex items-center justify-between rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium text-neutral-900 truncate">
                      {selectedFallback.label}
                    </p>
                    <p className="text-xs text-neutral-500 font-mono">
                      {selectedFallback.sku}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedFallback(null)}
                  >
                    Change
                  </Button>
                </div>
              ) : (
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                  <input
                    type="text"
                    value={fallbackSearch}
                    onChange={(e) => {
                      setFallbackSearch(e.target.value);
                      setShowFallbackDropdown(true);
                    }}
                    onFocus={() => setShowFallbackDropdown(true)}
                    placeholder="Search product, model, variant, or SKU..."
                    className={`${fieldCls} pl-9`}
                  />
                  {showFallbackDropdown && (
                    <div className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-lg border border-neutral-200 bg-white shadow-lg">
                      {fallbackOptions.length === 0 ? (
                        <p className="px-3 py-2.5 text-xs text-neutral-500">
                          {isSearchingFallback
                            ? "Searching..."
                            : "No matching SKUs found"}
                        </p>
                      ) : (
                        fallbackOptions.map((opt) => (
                          <button
                            type="button"
                            key={opt.variantUnitPriceId}
                            onClick={() => {
                              setSelectedFallback(opt);
                              setShowFallbackDropdown(false);
                              setFallbackSearch("");
                            }}
                            className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-neutral-50 border-b border-neutral-100 last:border-b-0 cursor-pointer"
                          >
                            <span className="font-medium text-neutral-900 truncate">
                              {opt.label}
                            </span>
                            <span className="shrink-0 font-mono text-neutral-500">
                              {opt.sku} · Stock {opt.stock}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Approved Qty *
              </label>
              <input
                type="number"
                min={1}
                step={1}
                value={effectiveApprovedQty}
                onChange={(e) => setApprovedQty(e.target.value)}
                className={fieldCls}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Unit Price (₹) *
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={effectiveUnitPrice}
                onChange={(e) => setUnitPrice(e.target.value)}
                className={fieldCls}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Discount (₹)
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={discountAmount}
                onChange={(e) => setDiscountAmount(e.target.value)}
                className={fieldCls}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Shipping (₹)
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={shippingCharge}
                onChange={(e) => setShippingCharge(e.target.value)}
                className={fieldCls}
              />
            </div>
          </div>

          {isShortForApproved && liveStock && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>
                Approved quantity ({parsedApprovedQty}) exceeds live available
                stock ({liveStock.quantityAvailable}). Short by{" "}
                <strong>
                  {parsedApprovedQty - liveStock.quantityAvailable}
                </strong>{" "}
                units — lower quantity or add stock before converting.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="bulk-order-payment-status"
                className="block text-xs font-semibold text-neutral-700 mb-1"
              >
                Payment Status *
              </label>
              <Select
                id="bulk-order-payment-status"
                value={paymentStatus}
                onValueChange={(val) =>
                  setPaymentStatus(val as "pending" | "paid")
                }
                options={[
                  {
                    value: "pending",
                    label: "Pending (Invoice / Bank Transfer / COD)",
                  },
                  {
                    value: "paid",
                    label: "Paid (Settlement Received)",
                  },
                ]}
                searchable={false}
                portal={true}
                className="w-full [&_.ui-dropdown-trigger]:h-[38px] [&_.ui-dropdown-trigger]:rounded-lg"
              />
            </div>
            {paymentStatus === "paid" && (
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Payment Reference (Optional)
                </label>
                <input
                  type="text"
                  value={paymentReference}
                  onChange={(e) => setPaymentReference(e.target.value)}
                  placeholder="UTR / Cheque / Transaction ID"
                  className={fieldCls}
                />
              </div>
            )}
          </div>

          <div className="space-y-3 border-t border-neutral-200 pt-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-neutral-600">
              Delivery Address
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  Recipient Name *
                </label>
                <input
                  type="text"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  className={fieldCls}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  Phone Number *
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-medium text-neutral-500">
                    +91
                  </span>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={recipientPhone}
                    onChange={(e) =>
                      setRecipientPhone(
                        e.target.value.replace(/\D/g, "").slice(0, 10)
                      )
                    }
                    className={`${fieldCls} pl-10`}
                  />
                </div>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className={postOffices.length > 0 ? "" : "sm:col-span-2"}>
                <label className="flex items-center justify-between text-xs font-medium text-neutral-700 mb-1">
                  <span>PIN Code (6 digits) *</span>
                  {isPincodeLoading && (
                    <span className="text-[11px] font-normal text-neutral-500">
                      Checking postal directory...
                    </span>
                  )}
                </label>
                <div className="relative">
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={6}
                    value={pincode}
                    onChange={(e) => handlePincodeChange(e.target.value)}
                    placeholder="e.g. 636001"
                    className={`${fieldCls} ${
                      pincodeLookupError && !isPincodeLoading
                        ? "border-amber-400 focus:border-amber-500 focus:ring-amber-500/20"
                        : ""
                    } pr-9`}
                  />
                  {isPincodeLoading && (
                    <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-neutral-400" />
                  )}
                </div>
                {pincodeLookupError && !isPincodeLoading && (
                  <p className="mt-1 text-[11px] font-medium text-amber-700">
                    {pincodeLookupError}. Enter City and State manually below.
                  </p>
                )}
              </div>

              {postOffices.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-neutral-700 mb-1">
                    Area / Post Office ({postOffices.length} found)
                  </label>
                  <Select
                    portal={true}
                    searchable={postOffices.length > 6}
                    value={selectedArea}
                    onValueChange={(val) => {
                      setSelectedArea(val);
                      if (
                        val &&
                        (!addressLine2.trim() || addressLine2 === selectedArea)
                      ) {
                        setAddressLine2(val);
                      }
                    }}
                    options={postOffices.map((po) => {
                      const cleanDesc = po.description
                        ?.replace(/•?\s*(non-delivery|delivery)/gi, "")
                        ?.replace(/^\s*•\s*/, "")
                        ?.trim();
                      return {
                        value: po.value,
                        label: cleanDesc ? `${po.label} (${cleanDesc})` : po.label,
                      };
                    })}
                    placeholder="Select area / locality..."
                    className="w-full [&_.ui-dropdown-trigger]:h-[38px] [&_.ui-dropdown-trigger]:rounded-lg"
                  />
                </div>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  Address Line 1 *
                </label>
                <input
                  type="text"
                  value={addressLine1}
                  onChange={(e) => setAddressLine1(e.target.value)}
                  placeholder="Building, street, area"
                  className={fieldCls}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  Address Line 2
                </label>
                <input
                  type="text"
                  value={addressLine2}
                  onChange={(e) => setAddressLine2(e.target.value)}
                  placeholder="Landmark / floor (optional)"
                  className={fieldCls}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="flex items-center justify-between text-xs font-medium text-neutral-700 mb-1">
                  <span>City *</span>
                  <span className="text-[10px] font-normal text-neutral-400">
                    {pincodeLookupError ? "Enter manually" : "Auto-filled"}
                  </span>
                </label>
                <input
                  type="text"
                  readOnly={isPincodeLoading}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder={
                    isPincodeLoading
                      ? "Fetching city..."
                      : pincodeLookupError
                        ? "Enter city / district"
                        : "Auto-filled from PIN code"
                  }
                  className={`${fieldCls} ${
                    isPincodeLoading
                      ? "bg-neutral-50 text-neutral-500 cursor-wait select-none"
                      : ""
                  }`}
                />
              </div>
              <div>
                <label className="flex items-center justify-between text-xs font-medium text-neutral-700 mb-1">
                  <span>State *</span>
                  <span className="text-[10px] font-normal text-neutral-400">
                    {pincodeLookupError ? "Enter manually" : "Auto-filled"}
                  </span>
                </label>
                <input
                  type="text"
                  readOnly={isPincodeLoading}
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  placeholder={
                    isPincodeLoading
                      ? "Fetching state..."
                      : pincodeLookupError
                        ? "Enter state"
                        : "Auto-filled from PIN code"
                  }
                  className={`${fieldCls} ${
                    isPincodeLoading
                      ? "bg-neutral-50 text-neutral-500 cursor-wait select-none"
                      : ""
                  }`}
                />
              </div>
            </div>
          </div>

          {acceptError && (
            <p className="text-xs font-medium text-red-600">{acceptError}</p>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-neutral-200 pt-3">
            <div className="text-xs text-neutral-600">
              Order Total:{" "}
              <span className="text-sm font-bold text-neutral-900">
                {formatPrice(estimatedTotal)}
              </span>
            </div>
            <Button
              type="submit"
              size="sm"
              disabled={
                isAcceptingOrder ||
                !hasSelectedSku ||
                parsedApprovedQty < 1 ||
                isShortForApproved
              }
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {isAcceptingOrder
                ? "Creating Order..."
                : "Confirm Order & Deduct Stock"}
            </Button>
          </div>
        </form>
      )}

      <div className="rounded-xl border border-neutral-200 bg-white p-4 sm:p-5 space-y-3">
        <span className="text-xs font-mono font-semibold uppercase tracking-wider text-neutral-400">
          Follow-up Comment
        </span>
        <textarea
          value={effectiveComment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Add notes about the call/contact with this customer..."
          rows={3}
          disabled={isClosed || isAccepted}
          className="w-full rounded-xl border border-neutral-300 bg-white p-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-hidden focus:border-secondary-600 focus:ring-2 focus:ring-secondary-600/20 disabled:bg-neutral-50 disabled:text-neutral-500"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          Dismiss
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          {!isClosed && !isAccepted && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isUpdatingStatus || isAcceptingOrder}
              onClick={handleSaveComment}
            >
              Save Comment
            </Button>
          )}
          {!isClosed && !isAccepted && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isUpdatingStatus || isAcceptingOrder}
              onClick={handleCloseEnquiry}
            >
              Close Enquiry
            </Button>
          )}
          {!isClosed && !isAccepted && !showAcceptForm && (
            <Button
              type="button"
              size="sm"
              disabled={isUpdatingStatus || isAcceptingOrder}
              onClick={() => setShowAcceptForm(true)}
              className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
            >
              <PackageCheck className="h-4 w-4" />
              <span>Accept &amp; Convert to Order</span>
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

export function AdminBulkOrderDetailModal({
  enquiry,
  open,
  onClose,
}: AdminBulkOrderDetailModalProps) {
  return (
    <FormModal
      open={open}
      onClose={onClose}
      title="Bulk Order Enquiry Details"
      description="Review requested stock against live inventory and accept into Sales Orders"
      size="lg"
    >
      {enquiry ? (
        <AdminBulkOrderDetailContent
          key={`${enquiry.id}-${open ? "open" : "closed"}`}
          enquiry={enquiry}
          open={open}
          onClose={onClose}
        />
      ) : null}
    </FormModal>
  );
}
