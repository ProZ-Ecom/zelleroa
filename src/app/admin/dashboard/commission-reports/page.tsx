"use client";

import { useState } from "react";
import { PageContainer } from "@/components/admin/PageContainer";
import type { CommissionReportRow } from "@/features/agents/services/commission-report.service";
import { errorMessage, useAdminObject } from "@/features/agents/hooks/use-admin-agents";
import { AdminFilterBar, type FilterField } from "@/features/agents/components/admin/AdminFilterBar";
import { MetricCard, Panel, SimpleTable, TableSkeleton, money } from "@/features/agents/components/shared";

interface Report {
  data: CommissionReportRow[];
  totals: Omit<CommissionReportRow, "agentId" | "agentName" | "agentCode">;
}

const FIELDS: FilterField[] = [
  { name: "agent", label: "Sales Partner", type: "agent" },
  { name: "dateFrom", label: "From", type: "date" },
  { name: "dateTo", label: "To", type: "date" },
];

export default function CommissionReportsPage() {
  const [filters, setFilters] = useState<Record<string, string>>({});
  const query = new URLSearchParams(Object.entries(filters).filter(([, v]) => v)).toString();
  const { data, isLoading, error } = useAdminObject<Report>("report", `/api/admin/commission-reports${query ? `?${query}` : ""}`);

  return (
    <PageContainer
      title="Commission Reports"
      description="Orders and sales come from orders placed in the range; commission figures from commissions created in the range."
      breadcrumbs={[{ label: "Dashboard", href: "/admin/dashboard" }, { label: "Commission reports" }]}
    >
      <div className="flex flex-col gap-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:grid-cols-4">
          <MetricCard label="Orders" value={isLoading || !data ? "—" : data.totals.orders} />
          <MetricCard label="Sales" value={isLoading || !data ? "—" : money(data.totals.sales)} hint="Product value, excl. delivery" />
          <MetricCard label="Total earned" value={isLoading || !data ? "—" : money(data.totals.totalEarned)} />
          <MetricCard label="Paid out" value={isLoading || !data ? "—" : money(data.totals.paid)} tone="good" />
          <MetricCard label="Pending" value={isLoading || !data ? "—" : money(data.totals.pending)} tone="warn" />
          <MetricCard label="Approved / in payout" value={isLoading || !data ? "—" : money(data.totals.approved)} tone="good" />
          <MetricCard label="Cancelled / reversed" value={isLoading || !data ? "—" : money(data.totals.cancelledOrReversed)} />
          <MetricCard label="Clawback due" value={isLoading || !data ? "—" : money(data.totals.clawbackDue)} tone={(data?.totals.clawbackDue ?? 0) > 0 ? "warn" : "default"} hint="Already paid, later reversed" />
        </div>

        <Panel>
          <AdminFilterBar fields={FIELDS} values={filters} onApply={setFilters} />
        </Panel>

        {error ? (
          <p className="py-10 text-center text-sm text-red-600">{errorMessage(error)}</p>
        ) : isLoading || !data ? (
          <Panel>
            <TableSkeleton />
          </Panel>
        ) : (
          <Panel title="By Sales Partner">
              <SimpleTable
                rows={data.data}
                rowKey={(r) => r.agentId}
                empty="No Sales Partner activity in this range."
                columns={[
                  { header: "Sales Partner", cell: (r) => `${r.agentName}${r.agentCode ? ` (${r.agentCode})` : ""}` },
                  { header: "Orders", cell: (r) => r.orders },
                  { header: "Sales", cell: (r) => money(r.sales) },
                  { header: "Pending", cell: (r) => money(r.pending) },
                  { header: "Approved", cell: (r) => money(r.approved) },
                  { header: "Paid", cell: (r) => money(r.paid) },
                  { header: "Cancelled / reversed", cell: (r) => money(r.cancelledOrReversed) },
                  { header: "Clawback due", cell: (r) => money(r.clawbackDue) },
                  { header: "Total earned", cell: (r) => <strong>{money(r.totalEarned)}</strong> },
                ]}
              />
            </Panel>
        )}
      </div>
    </PageContainer>
  );
}
