import { AdminOrderListTable } from "@/features/orders/components/AdminOrderListTable";

export default function BulkOrdersFilterPage() {
  return (
    <AdminOrderListTable
      orderSource="BULK_ORDER"
      emptyMessage="No converted bulk orders found."
    />
  );
}

