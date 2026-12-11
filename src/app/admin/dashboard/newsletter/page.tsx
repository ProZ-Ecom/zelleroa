"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import {
  Users,
  UserCheck,
  UserX,
  Send,
  Tag,
  Sparkles,
  Megaphone,
  Power,
  Mail,
  Check,
  AlertTriangle,
} from "lucide-react";
import { AdminContent, AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { AdminTableSkeleton } from "@/components/admin/AdminTableSkeleton";
import { StatsCard } from "@/components/admin/StatsCard";
import { DataTable } from "@/components/admin/data-table/DataTable";
import { FormModal } from "@/components/common/FormModal";
import { ExportButton } from "@/components/common/export-button";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { SearchInput } from "@/components/ui/search-input";
import { Input } from "@/components/ui/input";
import { ErrorState } from "@/components/ui/error-state";
import { toast } from "@/components/ui/Toast";
import { exportDataToCsv } from "@/lib/export-csv";
import { getOffers } from "@/features/offers/api/get-offers";
import { formatOfferDiscount } from "@/features/offers/constants/offer-options";
import { getAdminStyleList } from "@/features/styles/api/get-styles";
import {
  useAdminNewsletterCampaigns,
  useAdminSubscribers,
  useSendNewsletterCampaign,
  useToggleSubscriberStatus,
} from "@/features/newsletter/hooks/use-newsletter-admin";
import type {
  AdminNewsletterCampaignItem,
  AdminNewsletterSubscriberItem,
  NewsletterCampaignType,
  NewsletterSubscriberStatusFilter,
} from "@/features/newsletter/types";

type ActiveTab = "subscribers" | "campaigns";

function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === "object" && "message" in err) {
    const msg = (err as { message?: string }).message;
    if (msg) return msg;
  }
  return fallback;
}

const CAMPAIGN_TYPE_META: Record<
  NewsletterCampaignType,
  { label: string; badgeClass: string }
> = {
  OFFER: {
    label: "Offer",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  NEW_ARRIVALS: {
    label: "New Arrivals",
    badgeClass: "bg-purple-50 text-purple-800 border-purple-200",
  },
  CUSTOM: {
    label: "Announcement",
    badgeClass: "bg-sky-50 text-sky-800 border-sky-200",
  },
};

export default function AdminNewsletterPage() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("subscribers");

  // Subscribers filters
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] =
    useState<NewsletterSubscriberStatusFilter>("all");
  const [subPage, setSubPage] = useState(1);
  const [subPageSize, setSubPageSize] = useState(10);

  // Campaigns pagination
  const [campPage, setCampPage] = useState(1);
  const [campPageSize, setCampPageSize] = useState(10);

  // Compose modal state
  const [isComposeOpen, setIsComposeOpen] = useState(false);
  const [campaignType, setCampaignType] = useState<NewsletterCampaignType>("OFFER");
  const [selectedOfferId, setSelectedOfferId] = useState("");
  const [selectedStyleIds, setSelectedStyleIds] = useState<string[]>([]);
  const [styleSearch, setStyleSearch] = useState("");
  const [subject, setSubject] = useState("");
  const [headline, setHeadline] = useState("");
  const [message, setMessage] = useState("");
  const [ctaLabel, setCtaLabel] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const {
    data: subResponse,
    isLoading: isLoadingSubs,
    error: subError,
    refetch: refetchSubs,
  } = useAdminSubscribers({
    page: subPage,
    pageSize: subPageSize,
    search: search.trim() || undefined,
    status: statusFilter,
  });

  const {
    data: campResponse,
    isLoading: isLoadingCamps,
    refetch: refetchCamps,
  } = useAdminNewsletterCampaigns({
    page: campPage,
    pageSize: campPageSize,
  });

  const { data: activeOffersData, isLoading: isLoadingOffers } = useQuery({
    queryKey: ["admin", "offers", "for-newsletter"],
    enabled: isComposeOpen && campaignType === "OFFER",
    staleTime: 60 * 1000,
    queryFn: () => getOffers({ status: "active", limit: 100 }),
  });

  const { data: activeStylesData, isLoading: isLoadingStyles } = useQuery({
    queryKey: ["admin", "styles", "for-newsletter"],
    enabled: isComposeOpen && campaignType === "NEW_ARRIVALS",
    staleTime: 60 * 1000,
    queryFn: () => getAdminStyleList({ isActive: true, pageSize: 100 }),
  });

  const toggleMutation = useToggleSubscriberStatus();
  const sendCampaignMutation = useSendNewsletterCampaign();

  const subscribers = subResponse?.data.items ?? [];
  const stats = subResponse?.data.stats ?? { total: 0, active: 0, unsubscribed: 0 };
  const subTotal = subResponse?.meta?.total ?? subscribers.length;
  const subTotalPages =
    subResponse?.meta?.totalPages ?? Math.max(1, Math.ceil(subTotal / subPageSize));

  const campaigns = campResponse?.data.items ?? [];
  const migrationPending = campResponse?.data.migrationPending ?? false;
  const campTotal = campResponse?.meta?.total ?? campaigns.length;
  const campTotalPages =
    campResponse?.meta?.totalPages ?? Math.max(1, Math.ceil(campTotal / campPageSize));

  const activeOffers = useMemo(
    () => activeOffersData?.data ?? [],
    [activeOffersData]
  );

  const sortedStyles = useMemo(() => {
    const list = activeStylesData?.data ?? [];
    const term = styleSearch.trim().toLowerCase();
    const filtered = term
      ? list.filter(
          (s) =>
            s.name.toLowerCase().includes(term) ||
            s.productName.toLowerCase().includes(term)
        )
      : list;
    return [...filtered].sort((a, b) => {
      if (a.isNewArrival !== b.isNewArrival) return a.isNewArrival ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  }, [activeStylesData, styleSearch]);

  const resetComposeForm = (nextType: NewsletterCampaignType = "OFFER") => {
    setCampaignType(nextType);
    setSelectedOfferId("");
    setSelectedStyleIds([]);
    setStyleSearch("");
    setSubject("");
    setHeadline("");
    setMessage("");
    setCtaLabel(nextType === "OFFER" ? "Shop Offer Now" : "Explore New Arrivals");
    setFormError(null);
  };

  const openComposeModal = (presetType: NewsletterCampaignType = "OFFER") => {
    resetComposeForm(presetType);
    setIsComposeOpen(true);
  };

  const handleOfferSelect = (offerId: string) => {
    setSelectedOfferId(offerId);
    setFormError(null);
    const offer = activeOffers.find((o) => o.id === offerId);
    if (!offer) return;

    const discount = formatOfferDiscount(offer);
    setSubject(`Special Offer: ${offer.name} (${discount}) at Zellora`);
    setHeadline(`${offer.name} — ${discount}`);
    setMessage(
      offer.code
        ? `Enjoy ${discount} on ${offer.name}. Apply code ${offer.code} at checkout while the offer lasts!`
        : `Enjoy ${discount} on ${offer.name}. Shop the collection now before this offer ends.`
    );
    setCtaLabel("Shop Offer Now");
  };

  const handleToggleStyle = (styleId: string) => {
    setFormError(null);
    setSelectedStyleIds((prev) => {
      const exists = prev.includes(styleId);
      let next: string[];
      if (exists) {
        next = prev.filter((id) => id !== styleId);
      } else {
        if (prev.length >= 6) {
          toast.error("Selection limit", "You can feature up to 6 styles in one email.");
          return prev;
        }
        next = [...prev, styleId];
      }

      if (!subject.trim() && next.length > 0) {
        setSubject("New Arrivals Just Landed at Zellora");
        setHeadline("Fresh Styles Waiting for You");
        setMessage(
          "Discover our latest handcrafted arrivals curated for the season. Explore your favorites before they sell out."
        );
        setCtaLabel("Explore New Arrivals");
      }
      return next;
    });
  };

  const handleToggleStatus = async (subscriber: AdminNewsletterSubscriberItem) => {
    setTogglingId(subscriber.id);
    try {
      await toggleMutation.mutateAsync({
        id: subscriber.id,
        isActive: !subscriber.isActive,
      });
      toast.success(
        subscriber.isActive ? "Subscriber unsubscribed" : "Subscriber reactivated",
        subscriber.email
      );
      void refetchSubs();
    } catch (err) {
      toast.error("Failed to update status", getErrorMessage(err, "Please try again."));
    } finally {
      setTogglingId(null);
    }
  };

  const handleSendCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (stats.active === 0) {
      setFormError("There are no active subscribers to notify.");
      return;
    }
    if (campaignType === "OFFER" && !selectedOfferId) {
      setFormError("Please select an active offer.");
      return;
    }
    if (campaignType === "NEW_ARRIVALS" && selectedStyleIds.length === 0) {
      setFormError("Please select at least one style for New Arrivals.");
      return;
    }
    if (subject.trim().length < 3) {
      setFormError("Subject must be at least 3 characters.");
      return;
    }
    if (headline.trim().length < 3) {
      setFormError("Headline must be at least 3 characters.");
      return;
    }
    if (message.trim().length < 5) {
      setFormError("Message must be at least 5 characters.");
      return;
    }

    try {
      const result = await sendCampaignMutation.mutateAsync({
        type: campaignType,
        subject: subject.trim(),
        headline: headline.trim(),
        message: message.trim(),
        ...(campaignType === "OFFER" ? { offerId: selectedOfferId } : {}),
        ...(campaignType === "NEW_ARRIVALS" ? { styleIds: selectedStyleIds } : {}),
        ...(ctaLabel.trim() ? { ctaLabel: ctaLabel.trim() } : {}),
      });

      if (result.sentCount === 0) {
        toast.error(
          "Emails could not be sent",
          "Check your SMTP settings in .env and try again."
        );
      } else if (result.failedCount > 0) {
        toast.success(
          "Campaign partially sent",
          `Sent to ${result.sentCount} of ${result.recipientCount} active subscribers (${result.failedCount} failed).`
        );
      } else {
        toast.success(
          "Subscribers notified",
          `Campaign emailed to ${result.sentCount} active subscriber${result.sentCount === 1 ? "" : "s"}.`
        );
      }

      setIsComposeOpen(false);
      setActiveTab("campaigns");
      void refetchCamps();
    } catch (err) {
      setFormError(getErrorMessage(err, "Failed to send campaign"));
    }
  };

  const subscriberColumns: ColumnDef<AdminNewsletterSubscriberItem>[] = [
    {
      accessorKey: "email",
      header: "Email Address",
      cell: ({ row }) => (
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-cream-100 text-[var(--color-primary-600)]">
            <Mail className="h-4 w-4" />
          </div>
          <span className="font-medium text-neutral-900">{row.original.email}</span>
        </div>
      ),
    },
    {
      accessorKey: "isActive",
      header: "Status",
      cell: ({ row }) => (
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
            row.original.isActive
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : "border-neutral-200 bg-neutral-100 text-neutral-600"
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              row.original.isActive ? "bg-emerald-500" : "bg-neutral-400"
            }`}
          />
          {row.original.isActive ? "Active" : "Unsubscribed"}
        </span>
      ),
    },
    {
      accessorKey: "subscribedAt",
      header: "Subscribed On",
      cell: ({ row }) => (
        <span className="text-sm text-neutral-600">
          {formatDateTime(row.original.subscribedAt)}
        </span>
      ),
    },
    {
      accessorKey: "updatedAt",
      header: "Last Updated",
      cell: ({ row }) => (
        <span className="text-sm text-neutral-500">
          {formatDateTime(row.original.updatedAt)}
        </span>
      ),
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => {
        const isPending = togglingId === row.original.id;
        return (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isPending}
            onClick={() => handleToggleStatus(row.original)}
            className="h-8 rounded-lg text-xs font-semibold"
          >
            <Power className="mr-1.5 h-3.5 w-3.5" />
            {row.original.isActive ? "Unsubscribe" : "Reactivate"}
          </Button>
        );
      },
    },
  ];

  const campaignColumns: ColumnDef<AdminNewsletterCampaignItem>[] = [
    {
      accessorKey: "type",
      header: "Type",
      cell: ({ row }) => {
        const meta = CAMPAIGN_TYPE_META[row.original.type] ?? CAMPAIGN_TYPE_META.CUSTOM;
        return (
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}
          >
            {meta.label}
          </span>
        );
      },
    },
    {
      accessorKey: "subject",
      header: "Subject & Headline",
      cell: ({ row }) => (
        <div className="max-w-md space-y-0.5">
          <p className="font-semibold text-neutral-900 truncate">{row.original.subject}</p>
          <p className="text-xs text-neutral-500 truncate">{row.original.headline}</p>
        </div>
      ),
    },
    {
      id: "delivery",
      header: "Delivery",
      cell: ({ row }) => (
        <div className="text-sm">
          <span className="font-semibold text-neutral-900">
            {row.original.sentCount} / {row.original.recipientCount}
          </span>{" "}
          <span className="text-xs text-neutral-500">sent</span>
          {row.original.failedCount > 0 && (
            <span className="ml-1.5 text-xs text-red-600">
              ({row.original.failedCount} failed)
            </span>
          )}
        </div>
      ),
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => {
        const cls =
          row.original.status === "SENT"
            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
            : row.original.status === "PARTIAL"
              ? "border-amber-200 bg-amber-50 text-amber-800"
              : "border-red-200 bg-red-50 text-red-700";
        return (
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cls}`}
          >
            {row.original.status}
          </span>
        );
      },
    },
    {
      accessorKey: "sentAt",
      header: "Sent On",
      cell: ({ row }) => (
        <span className="text-sm text-neutral-600">
          {formatDateTime(row.original.sentAt)}
        </span>
      ),
    },
  ];

  if (subError) {
    return (
      <ErrorState
        message="Failed to load newsletter subscribers"
        onRetry={() => refetchSubs()}
      />
    );
  }

  return (
    <div className="flex flex-1 min-h-0 flex-col">
      <AdminPageHeader
        title="Newsletter & Subscribers"
        description="View newsletter subscribers and notify active subscribers about new arrivals or offers."
        actions={
          <Button
            onClick={() => openComposeModal("OFFER")}
            className="h-10 rounded-xl bg-stone-900 hover:bg-stone-800 text-[#D4AF37] border border-[#D4AF37]/30 px-4 text-sm font-semibold cursor-pointer"
          >
            <Send className="mr-2 h-4 w-4 text-[#D4AF37]" />
            Notify Subscribers
          </Button>
        }
      />

      <AdminContent>
        <div className="space-y-6">
          {/* Summary Stats */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatsCard
              title="Total Subscribers"
              value={stats.total}
              icon={Users}
            />
            <StatsCard
              title="Active Subscribers"
              value={stats.active}
              icon={UserCheck}
            />
            <StatsCard
              title="Unsubscribed"
              value={stats.unsubscribed}
              icon={UserX}
            />
          </div>

          {/* Section Tabs */}
          <div className="flex items-center gap-2 border-b border-neutral-200">
            <button
              type="button"
              onClick={() => setActiveTab("subscribers")}
              className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
                activeTab === "subscribers"
                  ? "border-secondary-600 text-secondary-600"
                  : "border-transparent text-neutral-500 hover:text-neutral-800"
              }`}
            >
              Subscribers ({stats.total})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("campaigns")}
              className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
                activeTab === "campaigns"
                  ? "border-secondary-600 text-secondary-600"
                  : "border-transparent text-neutral-500 hover:text-neutral-800"
              }`}
            >
              Sent Notifications ({campTotal})
            </button>
          </div>

          {activeTab === "subscribers" ? (
            <div className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-1 flex-wrap items-center gap-3">
                  <SearchInput
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setSubPage(1);
                    }}
                    placeholder="Search subscriber email..."
                    className="w-full sm:w-72"
                  />
                  <div className="w-44">
                    <Select
                      value={statusFilter}
                      onValueChange={(val) => {
                        setStatusFilter(val as NewsletterSubscriberStatusFilter);
                        setSubPage(1);
                      }}
                      options={[
                        { value: "all", label: "All Statuses" },
                        { value: "active", label: "Active" },
                        { value: "unsubscribed", label: "Unsubscribed" },
                      ]}
                    />
                  </div>
                </div>
                <ExportButton
                  onClick={() =>
                    exportDataToCsv(subscribers, "newsletter-subscribers", [
                      { header: "Email", accessor: (s) => s.email },
                      {
                        header: "Status",
                        accessor: (s) => (s.isActive ? "Active" : "Unsubscribed"),
                      },
                      {
                        header: "Subscribed On",
                        accessor: (s) => formatDateTime(s.subscribedAt),
                      },
                    ])
                  }
                  disabled={subscribers.length === 0}
                  className="h-10"
                />
              </div>

              {isLoadingSubs && !subResponse ? (
                <AdminTableSkeleton rows={6} columns={5} />
              ) : (
                <DataTable
                  columns={subscriberColumns}
                  data={subscribers}
                  pageSize={subPageSize}
                  pageSizeOptions={[10, 20, 50, 100]}
                  page={subPage}
                  totalPages={subTotalPages}
                  totalItems={subTotal}
                  onPageChange={setSubPage}
                  onPageSizeChange={(newSize) => {
                    setSubPageSize(newSize);
                    setSubPage(1);
                  }}
                  className="bg-white"
                />
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {migrationPending && (
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <p>
                    The <code>newsletter_campaigns</code> table has not been migrated to this
                    database yet. Emails can still be sent, and history will persist once{" "}
                    <code>npx prisma migrate deploy</code> is applied.
                  </p>
                </div>
              )}

              <div className="flex items-center justify-between">
                <p className="text-sm text-neutral-600">
                  History of Offer and New Arrival emails sent to active subscribers.
                </p>
                <Button
                  variant="outline"
                  onClick={() => openComposeModal("NEW_ARRIVALS")}
                  className="h-10 rounded-xl text-sm font-semibold"
                >
                  <Sparkles className="mr-2 h-4 w-4 text-[var(--color-primary-600)]" />
                  Send New Arrivals
                </Button>
              </div>

              {isLoadingCamps && !campResponse ? (
                <AdminTableSkeleton rows={5} columns={5} />
              ) : (
                <DataTable
                  columns={campaignColumns}
                  data={campaigns}
                  pageSize={campPageSize}
                  pageSizeOptions={[10, 20, 50]}
                  page={campPage}
                  totalPages={campTotalPages}
                  totalItems={campTotal}
                  onPageChange={setCampPage}
                  onPageSizeChange={(newSize) => {
                    setCampPageSize(newSize);
                    setCampPage(1);
                  }}
                  className="bg-white"
                />
              )}
            </div>
          )}
        </div>
      </AdminContent>

      {/* COMPOSE & SEND CAMPAIGN MODAL */}
      <FormModal
        open={isComposeOpen}
        onClose={() => {
          if (!sendCampaignMutation.isPending) setIsComposeOpen(false);
        }}
        title="Notify Active Subscribers"
        description="Send an email alert to all active subscribers for offers, new arrivals, or updates."
        size="lg"
      >
        <form onSubmit={handleSendCampaign} className="space-y-5">
          <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-xs font-medium text-emerald-800">
            <span>
              Recipients: <strong>{stats.active}</strong> active subscriber
              {stats.active === 1 ? "" : "s"}
            </span>
          </div>

          {/* Type selector */}
          <div>
            <label className="block text-xs font-semibold text-neutral-800 mb-2">
              Notification Type <span className="text-red-500">*</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {(
                [
                  {
                    id: "OFFER",
                    label: "Offer / Promo",
                    desc: "Highlight an active offer",
                    icon: Tag,
                  },
                  {
                    id: "NEW_ARRIVALS",
                    label: "New Arrivals",
                    desc: "Feature up to 6 styles",
                    icon: Sparkles,
                  },
                  {
                    id: "CUSTOM",
                    label: "Announcement",
                    desc: "General store update",
                    icon: Megaphone,
                  },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = campaignType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setCampaignType(opt.id);
                      setFormError(null);
                      if (opt.id === "OFFER") setCtaLabel("Shop Offer Now");
                      else if (opt.id === "NEW_ARRIVALS") setCtaLabel("Explore New Arrivals");
                      else setCtaLabel("Visit Zellora");
                    }}
                    className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition-all cursor-pointer ${
                      active
                        ? "border-secondary-600 bg-secondary-50 ring-1 ring-secondary-600"
                        : "border-neutral-200 bg-white hover:border-secondary-300"
                    }`}
                  >
                    <Icon
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        active ? "text-secondary-600" : "text-neutral-500"
                      }`}
                    />
                    <div>
                      <p className="text-xs font-semibold text-neutral-900">{opt.label}</p>
                      <p className="text-[11px] text-neutral-500">{opt.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Offer picker */}
          {campaignType === "OFFER" && (
            <div>
              <label className="block text-xs font-semibold text-neutral-800 mb-1.5">
                Select Active Offer <span className="text-red-500">*</span>
              </label>
              <Select
                value={selectedOfferId}
                onValueChange={handleOfferSelect}
                placeholder={
                  isLoadingOffers
                    ? "Loading active offers..."
                    : activeOffers.length === 0
                      ? "No active offers available"
                      : "Choose an active offer"
                }
                options={activeOffers.map((o) => ({
                  value: o.id,
                  label: `${o.name} (${formatOfferDiscount(o)}${o.code ? ` • ${o.code}` : ""})`,
                }))}
                expandContainer
              />
            </div>
          )}

          {/* New Arrivals style picker */}
          {campaignType === "NEW_ARRIVALS" && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-neutral-800">
                  Select Styles to Feature ({selectedStyleIds.length}/6){" "}
                  <span className="text-red-500">*</span>
                </label>
                <Input
                  value={styleSearch}
                  onChange={(e) => setStyleSearch(e.target.value)}
                  placeholder="Filter styles..."
                  className="h-8 w-44 text-xs"
                />
              </div>
              <div className="max-h-48 overflow-y-auto rounded-xl border border-neutral-200 divide-y divide-neutral-100">
                {isLoadingStyles ? (
                  <p className="p-4 text-center text-xs text-neutral-500">
                    Loading active styles...
                  </p>
                ) : sortedStyles.length === 0 ? (
                  <p className="p-4 text-center text-xs text-neutral-500">
                    No active styles found.
                  </p>
                ) : (
                  sortedStyles.map((style) => {
                    const checked = selectedStyleIds.includes(style.id);
                    return (
                      <button
                        key={style.id}
                        type="button"
                        onClick={() => handleToggleStyle(style.id)}
                        className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                          checked ? "bg-secondary-50" : "bg-white hover:bg-neutral-50"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                              checked
                                ? "border-secondary-600 bg-secondary-600 text-white"
                                : "border-neutral-300 bg-white"
                            }`}
                          >
                            {checked && <Check className="h-3 w-3" />}
                          </span>
                          <span className="font-medium text-neutral-900 truncate">
                            {style.name}
                          </span>
                          {style.isNewArrival && (
                            <span className="rounded bg-purple-100 px-1.5 py-0.5 text-[10px] font-semibold text-purple-700">
                              New
                            </span>
                          )}
                        </div>
                        <span className="shrink-0 font-semibold text-neutral-700">
                          ₹{style.basePrice.toLocaleString("en-IN")}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* Subject, Headline, Message */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-neutral-800 mb-1.5">
                Email Subject <span className="text-red-500">*</span>
              </label>
              <Input
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g. Festive Sale — 20% Off Everything"
                maxLength={200}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-800 mb-1.5">
                Email Headline <span className="text-red-500">*</span>
              </label>
              <Input
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder="e.g. Our Biggest Collection Drop Is Here"
                maxLength={200}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-neutral-800 mb-1.5">
              Message <span className="text-red-500">*</span>
            </label>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={3}
              maxLength={2000}
              placeholder="Write a short, engaging message for your subscribers..."
              className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-secondary-600 focus:ring-2 focus:ring-secondary-600/20"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-neutral-800 mb-1.5">
              Button Label (Optional)
            </label>
            <Input
              value={ctaLabel}
              onChange={(e) => setCtaLabel(e.target.value)}
              placeholder="e.g. Shop Offer Now"
              maxLength={80}
            />
          </div>

          {formError && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {formError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={sendCampaignMutation.isPending}
              onClick={() => setIsComposeOpen(false)}
              className="h-10 rounded-xl"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={sendCampaignMutation.isPending || stats.active === 0}
              className="h-10 rounded-xl bg-theme-primary hover:bg-theme-primary-hover px-5 text-sm font-semibold text-white"
            >
              <Send className="mr-2 h-4 w-4" />
              {sendCampaignMutation.isPending
                ? "Sending..."
                : `Send to ${stats.active} Subscriber${stats.active === 1 ? "" : "s"}`}
            </Button>
          </div>
        </form>
      </FormModal>
    </div>
  );
}
