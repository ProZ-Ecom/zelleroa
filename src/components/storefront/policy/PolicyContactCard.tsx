"use client";

import * as React from "react";
import { POLICY_CONTACT_INFO } from "@/constants/storefront";
import { useCustomerCompany } from "@/features/customers/hooks/use-customer-company";
import { formatPhone } from "@/lib/utils/format-phone";

export interface PolicyContactCardProps {
  companyName?: string;
  email?: string;
  phones?: readonly string[];
  children?: React.ReactNode;
}

function buildTelHref(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return `tel:+91${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return `tel:+${digits}`;
  return digits ? `tel:+${digits}` : `tel:${raw.trim()}`;
}

function normalizePhoneKey(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  return digits.length > 10 ? digits.slice(-10) : digits;
}

/** Shared legal/policy contact box synced with Admin Company Settings phones. */
export function PolicyContactCard({
  companyName,
  email = POLICY_CONTACT_INFO.email,
  phones,
  children,
}: PolicyContactCardProps) {
  const { data: company, isLoading } = useCustomerCompany();

  const resolvedCompanyName =
    companyName?.trim() ||
    company?.companyName?.trim() ||
    POLICY_CONTACT_INFO.companyName;

  const resolvedPhones = React.useMemo(() => {
    if (phones && phones.length > 0) return [...phones];

    const configured: string[] = [];
    const seen = new Set<string>();

    for (const candidate of [company?.phone, company?.secondaryPhone]) {
      const trimmed = candidate?.trim();
      if (!trimmed) continue;
      const key = normalizePhoneKey(trimmed);
      if (key && seen.has(key)) continue;
      if (key) seen.add(key);
      configured.push(trimmed);
    }

    return configured.length > 0 ? configured : [...POLICY_CONTACT_INFO.phones];
  }, [company?.phone, company?.secondaryPhone, phones]);

  return (
    <div className="rounded-xl border border-[var(--theme-border,#EBE0D0)] bg-[var(--theme-surface-alt,#FCF7EE)] p-5 mt-4 space-y-2">
      <p className="font-semibold text-neutral-900">{resolvedCompanyName}</p>
      <p className="text-sm text-neutral-700">
        <strong>Email:</strong>{" "}
        <a
          href={`mailto:${email}`}
          className="font-medium text-[var(--theme-primary,#5C1512)] hover:underline break-all"
        >
          {email}
        </a>
      </p>
      <div className="text-sm text-neutral-700 flex flex-wrap items-center gap-x-1">
        <strong>Phone:</strong>
        {isLoading && !company && !phones ? (
          <span className="inline-block h-4 w-44 rounded bg-neutral-200/80 animate-pulse ml-1" />
        ) : (
          resolvedPhones.map((phone, idx) => (
            <React.Fragment key={`${phone}-${idx}`}>
              {idx > 0 && <span className="text-neutral-500">, </span>}
              <a
                href={buildTelHref(phone)}
                className="font-medium text-[var(--theme-primary,#5C1512)] hover:underline whitespace-nowrap"
              >
                {formatPhone(phone, phone)}
              </a>
            </React.Fragment>
          ))
        )}
      </div>
      {children}
    </div>
  );
}

export default PolicyContactCard;
