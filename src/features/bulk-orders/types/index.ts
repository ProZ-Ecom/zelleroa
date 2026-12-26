export type BulkOrderEnquiryStatus = "new" | "contacted" | "accepted" | "closed";

export type BulkOrderAvailabilityStatus =
  | "IN_STOCK"
  | "LOW_STOCK"
  | "OUT_OF_STOCK";

export interface BulkOrderAvailabilityResponse {
  status: BulkOrderAvailabilityStatus;
  exceedsAvailable: boolean;
  message: string;
}

export interface BulkOrderProductOption {
  id: string;
  productName: string;
  modelName: string | null;
  colorName: string | null;
  colorHex: string | null;
  sizeName: string | null;
  sku: string;
  label: string;
  imageUrl: string | null;
}

export interface BulkOrderLinkedProductInfo {
  id: string;
  sku: string;
  productName: string;
  modelName: string | null;
  colorName: string | null;
  sizeName: string | null;
  label: string;
  catalogUnitPrice: number;
  imageUrl: string | null;
  stock: {
    quantityAvailable: number;
    sellable: number;
  };
}

export interface BulkOrderConvertedOrderSummary {
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  totalAmount: number;
}

export interface BulkOrderEnquiryResponse {
  id: string; // Public UUID
  name: string;
  email: string;
  phone: string;
  companyName: string | null;
  productInterest: string | null;
  variantUnitPriceId: string | null;
  quantity: number;
  approvedQuantity: number | null;
  quotedUnitPrice: number | null;
  message: string | null;
  adminComment: string | null;
  status: BulkOrderEnquiryStatus;
  acceptedAt: Date | null;
  productInfo: BulkOrderLinkedProductInfo | null;
  convertedOrder: BulkOrderConvertedOrderSummary | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  createdBy?: string | null; // User UUID if any
  updatedBy?: string | null; // User UUID if any
}

export interface AdminBulkOrderListItem {
  id: string; // Public UUID
  name: string;
  email: string;
  phone: string;
  companyName: string | null;
  productInterest: string | null;
  variantUnitPriceId: string | null;
  quantity: number;
  approvedQuantity: number | null;
  quotedUnitPrice: number | null;
  message: string | null;
  adminComment: string | null;
  status: BulkOrderEnquiryStatus;
  acceptedAt: Date | null;
  productInfo: BulkOrderLinkedProductInfo | null;
  convertedOrder: BulkOrderConvertedOrderSummary | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface AdminBulkOrderListParams {
  page?: number;
  pageSize?: number;
  limit?: number;
  search?: string;
  status?: BulkOrderEnquiryStatus;
  sortBy?: "name" | "email" | "quantity" | "status" | "createdAt" | "updatedAt";
  sortOrder?: "asc" | "desc";
}

export interface AdminBulkOrderListResponse {
  data: AdminBulkOrderListItem[];
  meta: {
    page: number;
    limit: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}
