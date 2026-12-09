"use client";

import { useState } from "react";
import {
  Check,
  Copy,
  MapPin,
  CreditCard,
  Truck,
  CalendarDays,
  User,
  Clock,
  FileText,
  Loader2,
  Package,
  Phone,
  Mail,
  ShieldCheck,
  XCircle,
  Undo2,
  SquarePen,
} from "lucide-react";
import { Tooltip } from "@/features/agents/components/Tooltip";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { formatDateTime, formatPrice } from "@/lib/utils";
import { formatPhone } from "@/lib/utils/format-phone";
import { OrderItemsList } from "./OrderItemsList";
import { OrderTotals } from "./OrderTotals";
import { OrderRequestsPanel } from "@/features/returns/components/OrderRequestsPanel";
import { OrderTimeline } from "@/features/returns/components/OrderTimeline";
import type { OrderDetailResponse, OrderDetail } from "../types";
import { WriteReviewModal, type ReviewTargetItem } from "@/features/reviews/components/WriteReviewModal";
import { ORDER_CARE_EMAIL, buildOrderCareMailto } from "@/constants/storefront";

function toReviewTarget(it: any): ReviewTargetItem {
  return {
    orderItemId: it.id,
    productId: it.productId,
    productName: it.productName,
    variantId: it.variantId,
    variantName: it.variantName,
    variantUnitPriceId: it.variantUnitPriceId,
    sku: it.sku,
    attributesSummary: it.attributes?.length
      ? it.attributes.map((a: any) => `${a.name}: ${a.value}`).join(" | ")
      : it.variantName,
    primaryImage: it.primaryImage || it.image || null,
    isReviewed: it.isReviewed,
    review: it.review,
  };
}

interface OrderDetailViewProps {
  order: OrderDetailResponse | OrderDetail;
  onCancel?: () => void;
  isCancelling?: boolean;
  canCancel?: boolean;
  /** Opens the return / replacement wizard (customer view). */
  onRequest?: (mode: "return" | "replacement") => void;
  /** Admin view: no customer actions. */
  readOnly?: boolean;
  onRefetch?: () => void;
}

function getStatusBadgeMeta(status?: string) {
  switch (status?.toLowerCase()) {
    case "delivered":
      return {
        bg: "bg-emerald-50 text-emerald-700 border-emerald-200",
        dot: "bg-emerald-500",
      };
    case "cancelled":
      return {
        bg: "bg-red-50 text-red-700 border-red-200",
        dot: "bg-red-500",
      };
    case "returned":
      return {
        bg: "bg-purple-50 text-purple-700 border-purple-200",
        dot: "bg-purple-500",
      };
    case "out_for_delivery":
    case "shipped":
      return {
        bg: "bg-blue-50 text-blue-700 border-blue-200",
        dot: "bg-blue-500",
      };
    case "packed":
    case "processing":
      return {
        bg: "bg-amber-50 text-amber-700 border-amber-200",
        dot: "bg-amber-500",
      };
    case "pending":
    case "confirmed":
      return {
        bg: "bg-orange-50 text-orange-700 border-orange-200",
        dot: "bg-orange-500",
      };
    default:
      return {
        bg: "bg-theme-surface-alt text-theme-text-muted border-theme-border",
        dot: "bg-theme-border",
      };
  }
}

const PROGRESS_STEPS: { key: string; label: string }[] = [
  { key: "pending", label: "Pending" },
  { key: "confirmed", label: "Confirmed" },
  { key: "processing", label: "Processing" },
  { key: "packed", label: "Packed" },
  { key: "shipped", label: "Shipped" },
  { key: "out_for_delivery", label: "Out for delivery" },
  { key: "delivered", label: "Delivered" },
];

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      title={copied ? "Copied" : `Copy ${label}`}
      aria-label={`Copy ${label}`}
      onClick={() => {
        navigator.clipboard
          ?.writeText(value)
          .then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          })
          .catch(() => {});
      }}
      className="inline-grid h-5 w-5 shrink-0 place-items-center rounded text-theme-text-muted hover:bg-theme-surface-alt hover:text-theme-text-primary transition-colors cursor-pointer"
    >
      {copied ? (
        <Check className="h-3 w-3 text-emerald-600" />
      ) : (
        <Copy className="h-3 w-3" />
      )}
    </button>
  );
}

function OrderProgress({ status }: { status?: string }) {
  const current = PROGRESS_STEPS.findIndex(
    (s) => s.key === String(status || "").toLowerCase()
  );
  if (current === -1) return null;
  return (
    <ol className="flex items-start overflow-x-auto rounded-2xl border border-theme-border bg-theme-surface px-4 py-4 shadow-2xs">
      {PROGRESS_STEPS.map((step, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <li key={step.key} className="flex min-w-[84px] flex-1 flex-col items-center text-center">
            <div className="flex w-full items-center">
              <span
                className={`h-0.5 flex-1 ${i === 0 ? "bg-transparent" : done || active ? "bg-emerald-400" : "bg-theme-border"}`}
              />
              <span
                className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border text-[10px] font-bold ${
                  done
                    ? "border-emerald-500 bg-emerald-500 text-white"
                    : active
                      ? "border-theme-secondary bg-theme-surface text-theme-secondary ring-4 ring-theme-secondary/15"
                      : "border-theme-border bg-theme-surface text-theme-text-muted"
                }`}
              >
                {done ? <Check className="h-3 w-3" /> : i + 1}
              </span>
              <span
                className={`h-0.5 flex-1 ${i === PROGRESS_STEPS.length - 1 ? "bg-transparent" : done ? "bg-emerald-400" : "bg-theme-border"}`}
              />
            </div>
            <span
              className={`mt-1.5 text-[10.5px] leading-tight ${
                active
                  ? "font-bold text-theme-text-primary"
                  : done
                    ? "font-medium text-theme-text-subtle"
                    : "text-theme-text-muted"
              }`}
            >
              {step.label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function OrderDetailView({
  order,
  onCancel,
  isCancelling = false,
  canCancel = false,
  onRequest,
  readOnly = false,
  onRefetch,
}: OrderDetailViewProps) {
  const [reviewModalState, setReviewModalState] = useState<{
    isOpen: boolean;
    orderNumber?: string;
    items?: ReviewTargetItem[];
    selectedItem?: ReviewTargetItem | null;
  }>({ isOpen: false });
  const shippingAddress =
    ("shippingAddress" in order ? order.shippingAddress : (order as any).address) ||
    null;
  const billingAddress =
    ("billingAddress" in order ? order.billingAddress : null) || null;
  const customer = "customer" in order ? order.customer : (order as any).user;
  const shippingCharge =
    "shippingCharge" in order
      ? order.shippingCharge
      : (order as any).shippingAmount || 0;
  const statusHistory =
    "statusHistory" in order ? order.statusHistory || [] : [];
  const delivery = "delivery" in order ? order.delivery : (order as any).delivery;
  const courierShipment =
    "courierShipment" in order ? order.courierShipment : (order as any).courierShipment;

  const placedByAgent = "placedByAgent" in order ? order.placedByAgent : null;
  const statusMeta = getStatusBadgeMeta(order.status);
  const paymentStatus = (order as any).paymentStatus || (order as any).payment_status;

  const formattedDate = order.createdAt
    ? new Date(order.createdAt).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";

  return (
    <div className="space-y-6">
      {/* Top Details Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-2 border-b border-theme-border-subtle">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-xl sm:text-2xl font-black text-theme-text-primary font-mono tracking-tight">
              {order.orderNumber}
            </h1>
            {readOnly && <CopyButton value={order.orderNumber} label="order number" />}
          </div>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-theme-text-subtle font-medium">
            <CalendarDays className="h-3.5 w-3.5 text-theme-text-muted" />
            Placed on {formattedDate}
          </p>
          {placedByAgent && (
            <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-full border border-theme-border bg-theme-surface-alt px-2.5 py-1 text-[11px] font-semibold text-theme-text-primary">
              <User className="h-3 w-3 text-theme-text-muted" />
              Ordered by Sales Partner: {placedByAgent.name}
              {placedByAgent.agentCode ? ` (${placedByAgent.agentCode})` : ""}
            </p>
          )}
        </div>

        {/* Admin modal already shows status badges and invoice actions in its toolbar */}
        <div className={`flex flex-wrap items-center gap-2.5 ${readOnly ? "hidden" : ""}`}>
          {/* Order Status Badge */}
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold uppercase tracking-wider ${statusMeta.bg}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dot}`} />
            {String(order.status).replace(/_/g, " ")}
          </span>

          {/* Payment Status Badge */}
          {paymentStatus && (
            <span
              className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold uppercase tracking-wider ${
                paymentStatus.toLowerCase() === "paid"
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : "bg-amber-50 text-amber-700 border-amber-200"
              }`}
            >
              {paymentStatus}
            </span>
          )}

          {/* Download Invoice */}
          <Link href={`/invoice/${order.id}`} target="_blank" rel="noopener noreferrer">
            <Button
              variant="outline"
              size="sm"
              className="rounded-xl text-xs font-semibold min-h-[36px]"
            >
              <FileText className="mr-1.5 h-3.5 w-3.5" />
              Download Invoice
            </Button>
          </Link>

          {/* Cancel Order Action */}
          {canCancel && (
            <Button
              variant="outline"
              size="sm"
              className="text-red-700 border-red-200 hover:bg-red-50 rounded-xl text-xs font-semibold min-h-[36px]"
              onClick={onCancel}
              disabled={isCancelling}
            >
              {isCancelling && (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              )}
              Cancel Order
            </Button>
          )}

          {/* Return / Replace Action */}
          {!readOnly && order.status === "delivered" && (
            (order as any).returnWindow?.eligible === false ? (
              <span
                className="inline-flex items-center gap-1.5 rounded-xl border border-theme-border bg-theme-surface-alt px-3 py-1.5 text-xs font-semibold text-theme-text-muted opacity-70 cursor-not-allowed select-none"
                title="Return window expired. Products can only be returned within 3 days of delivery."
              >
                <Undo2 className="h-3.5 w-3.5 text-theme-text-muted" />
                Return Expired (3-Day Limit)
              </span>
            ) : (
              <Button
                variant="outline"
                size="sm"
                className="btn-return-replace rounded-xl text-xs font-bold min-h-[36px] shadow-xs inline-flex items-center gap-1.5"
                onClick={() => onRequest?.("return")}
              >
                <Undo2 className="mr-1.5 h-3.5 w-3.5 stroke-[2.5]" />
                <span>Return / Replace</span>
                {(order as any).returnWindow?.daysLeft ? (
                  <span className="return-badge ml-1 rounded px-1.5 py-0.5 text-[10px] font-extrabold tracking-normal">
                    {(order as any).returnWindow.daysLeft}d left
                  </span>
                ) : null}
              </Button>
            )
          )}

          {/* Write a Review Action */}
          {!readOnly && order.status === "delivered" && (() => {
            const reviewLabel =
              order.items?.length && order.items.every((it) => it.isReviewed)
                ? "Reviewed"
                : "Write Review";
            return (
              <Tooltip content={reviewLabel}>
                <Button
                  variant="outline"
                  size="sm"
                  aria-label={reviewLabel}
                  onClick={() => {
                    const mapped = (order.items || []).map(toReviewTarget);
                    setReviewModalState({
                      isOpen: true,
                      orderNumber: order.orderNumber,
                      items: mapped,
                      selectedItem: mapped.find((m) => !m.isReviewed) || mapped[0] || null,
                    });
                  }}
                  className="border-amber-300 bg-amber-50/80 hover:bg-amber-100 text-amber-900 rounded-xl h-9 w-9 p-0"
                >
                  <SquarePen className="h-4 w-4" />
                </Button>
              </Tooltip>
            );
          })()}
        </div>
      </div>

      {readOnly && (
        <>
          <OrderProgress status={order.status} />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: "Items", value: String(order.items?.length || 0) },
              { label: "Order total", value: formatPrice(Number(order.totalAmount || 0)) },
              { label: "Payment", value: String(paymentStatus || "pending").replace(/_/g, " ") },
              { label: "Placed", value: formattedDate },
            ].map((f) => (
              <div
                key={f.label}
                className="rounded-xl border border-theme-border bg-theme-surface px-3.5 py-2.5 shadow-2xs"
              >
                <p className="text-[10.5px] font-semibold uppercase tracking-wider text-theme-text-muted">
                  {f.label}
                </p>
                <p className="mt-0.5 text-sm font-bold capitalize text-theme-text-primary tabular-nums">
                  {f.value}
                </p>
              </div>
            ))}
          </div>
        </>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 items-start">
        {/* Main Content (2 Columns) */}
        <div className="lg:col-span-2 space-y-6">
          {/* 1. Order Items Card */}
          <div className="rounded-2xl border border-theme-border bg-theme-surface shadow-2xs overflow-hidden">
            <div className="bg-theme-surface-alt border-b border-theme-border-subtle px-5 py-3.5 flex items-center justify-between">
              <h2 className="text-sm sm:text-base font-bold text-theme-text-primary flex items-center gap-2">
                <Package className="h-4 w-4 text-theme-secondary" />
                Order Items ({order.items?.length || 0})
              </h2>
            </div>
            <div className="p-5">
              <OrderItemsList
                items={order.items || []}
                isDelivered={!readOnly && order.status === "delivered"}
                onReviewItem={(it) => {
                  const mapped = (order.items || []).map(toReviewTarget);
                  setReviewModalState({
                    isOpen: true,
                    orderNumber: order.orderNumber,
                    items: mapped,
                    selectedItem: toReviewTarget(it),
                  });
                }}
              />
            </div>
          </div>

          {/* 2. Three Info Cards: Customer, Address & Staff */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Customer Details */}
            {customer && (
              <div className="rounded-2xl border border-theme-border bg-theme-surface shadow-2xs overflow-hidden">
                <div className="bg-theme-surface-alt border-b border-theme-border-subtle px-4 py-3 flex items-center gap-2">
                  <User className="h-4 w-4 text-theme-secondary" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-theme-text-primary">
                    Customer Details
                  </h3>
                </div>
                <div className="p-4 text-xs space-y-1 text-theme-text-subtle">
                  <p className="font-bold text-theme-text-primary text-sm">
                    {customer.name || "Customer"}
                  </p>
                  {customer.customerId && (
                    <p className="font-mono text-[11px] text-theme-text-muted">
                      ID: {customer.customerId}
                    </p>
                  )}
                  {customer.email && (
                    <p className="flex items-center gap-1.5 truncate pt-0.5">
                      <Mail className="h-3 w-3 shrink-0 text-theme-text-muted" />
                      {readOnly ? (
                        <a href={`mailto:${customer.email}`} className="truncate hover:underline">
                          {customer.email}
                        </a>
                      ) : (
                        <span className="truncate">{customer.email}</span>
                      )}
                      {readOnly && <CopyButton value={customer.email} label="email" />}
                    </p>
                  )}
                  {customer.phone && (
                    <p className="flex items-center gap-1.5 pt-0.5">
                      <Phone className="h-3 w-3 shrink-0 text-theme-text-muted" />
                      {readOnly ? (
                        <a href={`tel:${customer.phone}`} className="hover:underline">
                          {formatPhone(customer.phone)}
                        </a>
                      ) : (
                        <span>{formatPhone(customer.phone)}</span>
                      )}
                      {readOnly && <CopyButton value={formatPhone(customer.phone)} label="phone" />}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Delivery Address */}
            {shippingAddress && (
              <div className="rounded-2xl border border-theme-border bg-theme-surface shadow-2xs overflow-hidden">
                <div className="bg-theme-surface-alt border-b border-theme-border-subtle px-4 py-3 flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-theme-secondary" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-theme-text-primary">
                    Delivery Address
                  </h3>
                  {readOnly && (
                    <span className="ml-auto">
                      <CopyButton
                        label="address"
                        value={[
                          shippingAddress.fullName,
                          [shippingAddress.addressLine1, shippingAddress.addressLine2].filter(Boolean).join(", "),
                          shippingAddress.landmark ? `Landmark: ${shippingAddress.landmark}` : "",
                          `${shippingAddress.city}, ${shippingAddress.state} ${shippingAddress.pincode ?? ""}`.trim(),
                          shippingAddress.phone ? `Phone: ${formatPhone(shippingAddress.phone)}` : "",
                        ]
                          .filter(Boolean)
                          .join("\n")}
                      />
                    </span>
                  )}
                </div>
                <div className="p-4 text-xs text-theme-text-subtle space-y-1">
                  <p className="font-bold text-theme-text-primary text-sm">
                    {shippingAddress.fullName}
                  </p>
                  <p className="line-clamp-2">
                    {shippingAddress.addressLine1}
                    {shippingAddress.addressLine2
                      ? `, ${shippingAddress.addressLine2}`
                      : ""}
                  </p>
                  {shippingAddress.landmark && (
                    <p className="text-[11px] text-theme-text-muted">
                      Landmark: {shippingAddress.landmark}
                    </p>
                  )}
                  <p>
                    {shippingAddress.city}, {shippingAddress.state}{" "}
                    {shippingAddress.pincode ? `- ${shippingAddress.pincode}` : ""}
                  </p>
                  <p>{shippingAddress.country || "India"}</p>
                  {shippingAddress.phone && (
                    <p className="flex items-center gap-1.5 text-theme-text-muted pt-1">
                      <Phone className="h-3 w-3 shrink-0" />
                      <span>{formatPhone(shippingAddress.phone)}</span>
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Referral & commission (admin only - the API sends this for admin requests only) */}
            {"referral" in order && order.referral && (
              <div className="rounded-2xl border border-theme-border bg-theme-surface shadow-2xs overflow-hidden">
                <div className="bg-theme-surface-alt border-b border-theme-border-subtle px-4 py-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-theme-text-primary">
                    Referral &amp; Commission
                  </h3>
                </div>
                <dl className="p-4 text-xs grid grid-cols-2 gap-x-3 gap-y-2">
                  <dt className="text-theme-text-muted">Order source</dt>
                  <dd className="font-semibold text-theme-text-primary text-right">
                    {({ CUSTOMER_DIRECT: "Customer Direct", AGENT_PLACED_FOR_CUSTOMER: "Agent Placed", AGENT_OWN: "Agent Own", POS: "Counter (POS)", BULK_ORDER: "Bulk Order" } as Record<string, string>)[order.referral.orderSource] ?? order.referral.orderSource}
                  </dd>
                  <dt className="text-theme-text-muted">Ordered by</dt>
                  <dd className="font-semibold text-theme-text-primary text-right">{order.referral.orderedByName ?? "—"}</dd>
                  {order.referral.manualCustomer && (
                    <>
                      <dt className="text-theme-text-muted">Customer account</dt>
                      <dd className="font-semibold text-theme-text-primary text-right">
                        Not registered ({order.referral.manualCustomer.name}
                        {order.referral.manualCustomer.phone ? `, ${order.referral.manualCustomer.phone}` : ""})
                      </dd>
                    </>
                  )}
                  <dt className="text-theme-text-muted">Referral code</dt>
                  <dd className="font-mono font-semibold text-theme-text-primary text-right">{order.referral.referralCode ?? "—"}</dd>
                  <dt className="text-theme-text-muted">Referred Sales Partner</dt>
                  <dd className="font-semibold text-theme-text-primary text-right">
                    {order.referral.agentName}
                    {order.referral.agentCode ? ` (${order.referral.agentCode})` : ""}
                  </dd>
                  <dt className="text-theme-text-muted">Commission %</dt>
                  <dd className="font-semibold text-theme-text-primary text-right">{order.referral.commissionPercentage}%</dd>
                  <dt className="text-theme-text-muted">Commission amount</dt>
                  <dd className="font-semibold text-theme-text-primary text-right">{formatPrice(order.referral.commissionAmount)}</dd>
                  <dt className="text-theme-text-muted">Commission status</dt>
                  <dd className="font-semibold capitalize text-theme-text-primary text-right">
                    {order.referral.commissionStatus.replace(/_/g, " ")}
                  </dd>
                </dl>
              </div>
            )}

            {/* Payment details (admin only - the API sends this for admin requests only) */}
            {"payments" in order && order.payments && (
              <div className="rounded-2xl border border-theme-border bg-theme-surface shadow-2xs overflow-hidden">
                <div className="bg-theme-surface-alt border-b border-theme-border-subtle px-4 py-3 flex items-center gap-2">
                  <CreditCard className="h-4 w-4 text-theme-secondary" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-theme-text-primary">
                    Payment Details
                  </h3>
                </div>
                <div className="p-4 text-xs space-y-3 text-theme-text-subtle">
                  {order.payments.length === 0 ? (
                    <p className="text-theme-text-muted">
                      No payment recorded yet. Status: <span className="font-semibold capitalize">{paymentStatus ?? "pending"}</span>
                    </p>
                  ) : (
                    order.payments.map((p) => (
                      <dl
                        key={p.id}
                        className="grid grid-cols-2 gap-x-3 gap-y-1.5 pb-3 border-b border-theme-border-subtle last:border-0 last:pb-0"
                      >
                        <dt className="text-theme-text-muted">Method</dt>
                        <dd className="font-semibold text-theme-text-primary text-right">{p.methodName}</dd>
                        <dt className="text-theme-text-muted">Amount</dt>
                        <dd className="font-semibold text-theme-text-primary text-right">{formatPrice(p.amount)}</dd>
                        <dt className="text-theme-text-muted">Status</dt>
                        <dd className="font-semibold capitalize text-theme-text-primary text-right">{p.status}</dd>
                        {p.gateway && (
                          <>
                            <dt className="text-theme-text-muted">Gateway</dt>
                            <dd className="font-semibold capitalize text-theme-text-primary text-right">{p.gateway}</dd>
                          </>
                        )}
                        {p.gatewayPaymentId && (
                          <>
                            <dt className="text-theme-text-muted">
                              {p.gateway ? "Payment ID" : "Reference"}
                            </dt>
                            <dd className="font-mono text-[11px] text-theme-text-primary text-right break-all">{p.gatewayPaymentId}</dd>
                          </>
                        )}
                        {p.gatewayOrderId && (
                          <>
                            <dt className="text-theme-text-muted">Gateway order</dt>
                            <dd className="font-mono text-[11px] text-theme-text-primary text-right break-all">{p.gatewayOrderId}</dd>
                          </>
                        )}
                        <dt className="text-theme-text-muted">Date</dt>
                        <dd className="text-theme-text-primary text-right">{formatDateTime(p.createdAt)}</dd>
                      </dl>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* Assigned Delivery Staff */}
            {/* <div className="rounded-2xl border border-theme-border bg-theme-surface shadow-2xs overflow-hidden">
              <div className="bg-theme-surface-alt border-b border-theme-border-subtle px-4 py-3 flex items-center gap-2">
                <Truck className="h-4 w-4 text-theme-secondary" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-theme-text-primary">
                  Assigned Staff
                </h3>
              </div>
              <div className="p-4 text-xs space-y-2 text-theme-text-subtle">
                {delivery?.staff ? (
                  <>
                    <div className="flex items-center gap-2.5">
                      <div className="grid h-8 w-8 place-items-center rounded-xl bg-theme-surface-alt border border-theme-border text-theme-primary text-xs font-bold shrink-0">
                        {delivery.staff.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-theme-text-primary truncate">
                          {delivery.staff.name}
                        </p>
                        {delivery.assignmentStatus && (
                          <span className="inline-block text-[10px] font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded capitalize">
                            {delivery.assignmentStatus.replace(/_/g, " ")}
                          </span>
                        )}
                      </div>
                    </div>
                    {delivery.staff.phone && (
                      <p className="flex items-center gap-1.5 text-xs text-theme-text-muted">
                        <Phone className="h-3 w-3 shrink-0" />
                        <span className="font-mono">{formatPhone(delivery.staff.phone)}</span>
                      </p>
                    )}
                    {delivery.staff.email && (
                      <p className="text-xs truncate text-theme-text-muted">
                        {delivery.staff.email}
                      </p>
                    )}
                    {delivery.assignedAt && (
                      <p className="text-[11px] text-theme-text-muted pt-1">
                        Assigned on {formatDateTime(delivery.assignedAt)}
                      </p>
                    )}
                  </>
                ) : (
                  <div className="py-2">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-theme-text-muted bg-theme-surface-alt px-2.5 py-0.5 rounded-full border border-theme-border">
                      Unassigned
                    </span>
                    <p className="text-xs text-theme-text-muted mt-2">
                      {readOnly
                        ? "No delivery staff assigned yet."
                        : "No delivery staff assigned yet. Kitchen is packaging your order."}
                    </p>
                  </div>
                )}
              </div>
            </div> */}

            {/* Courier Shipment Tracking */}
            {courierShipment && (
              <div className="rounded-2xl border border-theme-border bg-theme-surface shadow-2xs overflow-hidden">
                <div className="bg-theme-surface-alt border-b border-theme-border-subtle px-4 py-3 flex items-center gap-2">
                  <Truck className="h-4 w-4 text-theme-secondary" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-theme-text-primary">
                    Shipment Tracking
                  </h3>
                </div>
                <div className="p-4 text-xs space-y-2 text-theme-text-subtle">
                  <p className="font-bold text-theme-text-primary">
                    {courierShipment.carrier}
                  </p>
                  <p className="font-mono text-theme-text-muted">
                    AWB: {courierShipment.trackingNumber}
                  </p>
                  <span className="inline-block text-[10px] font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded capitalize">
                    {courierShipment.status.replace(/_/g, " ")}
                  </span>
                  {courierShipment.trackingUrl && (
                    <a
                      href={courierShipment.trackingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block text-xs font-semibold text-theme-primary hover:underline pt-1"
                    >
                      Track on carrier site →
                    </a>
                  )}
                  {courierShipment.timeline?.length > 0 && (
                    <ul className="pt-2 space-y-1.5 border-t border-theme-border-subtle mt-2">
                      {courierShipment.timeline
                        .slice()
                        .reverse()
                        .map((event: any, idx: number) => (
                          <li key={idx} className="text-[11px] text-theme-text-muted">
                            <span className="font-semibold text-theme-text-secondary capitalize">
                              {event.status.replace(/_/g, " ")}
                            </span>
                            {event.location ? ` — ${event.location}` : ""}
                            <span className="block">
                              {formatDateTime(event.trackedAt)}
                            </span>
                          </li>
                        ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Order Notes */}
          {order.notes && (
            <div className="rounded-2xl border border-theme-border bg-theme-surface shadow-2xs overflow-hidden">
              <div className="bg-theme-surface-alt border-b border-theme-border-subtle px-4 py-3 flex items-center gap-2">
                <FileText className="h-4 w-4 text-theme-secondary" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-theme-text-primary">
                  Order Notes & Instructions
                </h3>
              </div>
              <div className="p-4 text-xs text-theme-text-secondary">
                <p className="italic bg-theme-surface-warm p-3 rounded-xl border border-theme-border">
                  &ldquo;{order.notes}&rdquo;
                </p>
              </div>
            </div>
          )}

          {/* Cancellation details + refund status */}
          {"cancellation" in order && order.cancellation && (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-900 space-y-1">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <XCircle className="h-4 w-4" /> Order cancelled
              </h3>
              <p>
                <span className="font-semibold">Reason:</span> {order.cancellation.reason || "—"}
              </p>
              {order.cancellation.comment && (
                <p>
                  <span className="font-semibold">Comment:</span> {order.cancellation.comment}
                </p>
              )}
              <p className="text-xs">
                Cancelled {order.cancellation.cancelledAt ? formatDateTime(order.cancellation.cancelledAt) : ""}
                {order.cancellation.cancelledBy ? ` by ${order.cancellation.cancelledBy}` : ""}
              </p>
              {(order.refunds ?? []).length > 0 &&
                order.refunds!.map((r) => (
                  <p key={r.id} className="text-xs font-semibold">
                    Refund of {formatPrice(r.amount)}: {r.status}
                  </p>
                ))}
            </div>
          )}

          {/* Returns & replacements */}
          {("returnRequests" in order || order.status === "delivered") && (
            <OrderRequestsPanel order={order as OrderDetailResponse} onRequest={onRequest} readOnly={readOnly} />
          )}

          {/* Full order + return/replacement timeline */}
          {"timeline" in order && order.timeline && order.timeline.length > 0 && (
            <div className="rounded-2xl border border-theme-border bg-theme-surface shadow-2xs overflow-hidden">
              <div className="bg-theme-surface-alt border-b border-theme-border-subtle px-5 py-3.5 flex items-center gap-2">
                <Clock className="h-4 w-4 text-theme-secondary" />
                <h3 className="text-sm font-bold text-theme-text-primary">Order Status Timeline</h3>
              </div>
              <div className="p-5">
                <OrderTimeline events={order.timeline} />
              </div>
            </div>
          )}

          {/* Status History Timeline (fallback when no computed timeline) */}
          {!("timeline" in order && order.timeline?.length) && statusHistory.length > 0 && (
            <div className="rounded-2xl border border-theme-border bg-theme-surface shadow-2xs overflow-hidden">
              <div className="bg-theme-surface-alt border-b border-theme-border-subtle px-5 py-3.5 flex items-center gap-2">
                <Clock className="h-4 w-4 text-theme-secondary" />
                <h3 className="text-sm font-bold text-theme-text-primary">
                  Order Timeline & Updates
                </h3>
              </div>
              <div className="p-5 space-y-3 divide-y divide-theme-border-subtle">
                {statusHistory.map((item, idx) => {
                  const itemStatusMeta = getStatusBadgeMeta(item.status);
                  return (
                    <div
                      key={item.id || idx}
                      className="flex items-start gap-3 pt-3 first:pt-0 text-xs"
                    >
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${itemStatusMeta.bg}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${itemStatusMeta.dot}`} />
                        {item.status.replace(/_/g, " ")}
                      </span>

                      <div className="flex-1 min-w-0">
                        {item.note && (
                          <p className="text-theme-text-primary font-medium">
                            {item.note}
                          </p>
                        )}
                        <p className="text-[11px] text-theme-text-muted mt-0.5">
                          {formatDateTime(item.createdAt)}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Sidebar: Order Totals Summary & Order Support (Sticky) */}
        <div className={readOnly ? "lg:sticky lg:top-2" : "sticky top-24 space-y-4"}>
          <div className="rounded-2xl border border-theme-border bg-theme-surface shadow-2xs overflow-hidden">
            <div className="bg-theme-surface-alt border-b border-theme-border-subtle px-5 py-3.5">
              <h2 className="text-sm sm:text-base font-bold text-theme-text-primary">
                Order Summary
              </h2>
            </div>
            <div className="p-5">
              <OrderTotals
                totals={{
                  subtotal: Number(order.subtotal || 0),
                  taxAmount: Number(order.taxAmount || 0),
                  shippingAmount: Number(shippingCharge || 0),
                  discountAmount: Number(order.discountAmount || 0),
                  totalAmount: Number(order.totalAmount || 0),
                }}
                couponLabel={(order as any).couponCode}
              />
            </div>
          </div>

          {!readOnly && (
            <div className="rounded-2xl border border-theme-border bg-theme-surface shadow-2xs overflow-hidden">
              <div className="bg-theme-surface-alt border-b border-theme-border-subtle px-5 py-3 flex items-center gap-2">
                <Mail className="h-4 w-4 text-theme-secondary" />
                <h3 className="text-sm font-bold text-theme-text-primary">
                  Order Support
                </h3>
              </div>
              <div className="p-5 space-y-2.5 text-xs">
                <p className="text-theme-text-subtle leading-relaxed">
                  Need help with delivery, cancellation, or returns for this order? Email our Order Care team:
                </p>
                <a
                  href={buildOrderCareMailto(order.orderNumber)}
                  className="inline-flex items-center gap-2 rounded-xl border border-theme-border bg-theme-surface-alt px-3.5 py-2 font-semibold text-theme-primary hover:bg-theme-surface-warm transition-colors break-all"
                >
                  <Mail className="h-3.5 w-3.5 shrink-0" />
                  <span>{ORDER_CARE_EMAIL}</span>
                </a>
                <p className="text-[11px] text-theme-text-muted">
                  Includes Order ID{" "}
                  <span className="font-mono font-semibold text-theme-text-primary">
                    {order.orderNumber}
                  </span>{" "}
                  in your subject automatically.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {reviewModalState.isOpen && (
        <WriteReviewModal
          isOpen={reviewModalState.isOpen}
          onClose={() => setReviewModalState((prev) => ({ ...prev, isOpen: false }))}
          item={reviewModalState.selectedItem}
          orderItems={reviewModalState.items}
          orderNumber={reviewModalState.orderNumber}
          onSuccess={() => {
            onRefetch?.();
          }}
        />
      )}
    </div>
  );
}
