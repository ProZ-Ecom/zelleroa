"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, ShieldCheck } from "lucide-react";
import {
  LOGOS,
  ICONS,
  ORDER_CARE_EMAIL,
  buildOrderCareMailto,
} from "@/constants/storefront";
import { Modal } from "@/components/ui/modal";
import { ContactFormModal } from "@/features/contact/components/ContactFormModal";
import { useCustomerCompany } from "@/features/customers/hooks/use-customer-company";
import { useHeaderMenu } from "@/features/header-menu/hooks";
import type { HeaderNavItem } from "@/features/header-menu/types";
import {
  categoryHref,
  withGenderParam,
  withNavParam,
} from "@/features/customers/utils/catalog-listing-query";
import { cn } from "@/lib/utils";

function buildHeaderItemHref(item: HeaderNavItem): string {
  const gender =
    item.gender && item.gender !== "not_applicable" ? item.gender : null;
  if (item.categories.length > 0) {
    const baseHref =
      item.categories.length === 1 && !item.link
        ? categoryHref(item.categories[0])
        : item.link ?? "/category/all";
    return withNavParam(withGenderParam(baseHref, gender), item.id);
  }
  return withGenderParam(item.link ?? "/products", gender);
}

const SHOP_EXTRA_LINKS = [
  { label: "New Arrivals", href: "/products" },
  { label: "Offers & Deals", href: "/offers" },
];

const POLICY_LINKS = [
  { label: "About Us", href: "/about" },
  { label: "Terms & Conditions", href: "/terms-and-conditions" },
  { label: "Privacy Policy", href: "/privacy-policy" },
  { label: "Return & Refund Policy", href: "/return-refund-policy" },
  { label: "Shipping & Delivery Policy", href: "/shipping-policy" },
];

const SOCIAL_PLATFORMS = [
  {
    name: "facebook",
    label: "Facebook",
    icon: ICONS.facebook,
    bgClass: "bg-[#1877F2] hover:bg-[#1567d3] shadow-sm shadow-[#1877F2]/25",
  },
  {
    name: "instagram",
    label: "Instagram",
    icon: ICONS.instagram,
    bgClass: "bg-gradient-to-tr from-[#f09433] via-[#dc2743] to-[#bc1888] hover:opacity-90 shadow-sm shadow-pink-500/25",
  },
  {
    name: "youtube",
    label: "YouTube",
    icon: ICONS.youtube,
    bgClass: "bg-[#FF0000] hover:bg-[#d90000] shadow-sm shadow-red-500/25",
  },
  {
    name: "whatsapp",
    label: "WhatsApp",
    icon: ICONS.whatsapp1,
    bgClass: "bg-[#25D366] hover:bg-[#1ebc59] shadow-sm shadow-green-500/25",
  },
] as const;

function normalizeHttpUrl(url?: string | null): string | null {
  const trimmed = url?.trim();
  if (!trimmed) return null;
  return trimmed.startsWith("http://") || trimmed.startsWith("https://")
    ? trimmed
    : `https://${trimmed}`;
}

function normalizeWhatsappHref(raw?: string | null): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return null;
  const clean = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${clean}`;
}

function formatWhatsappDisplay(raw?: string | null): string {
  const trimmed = raw?.trim() || "";
  const urlMatch = trimmed.match(/wa\.me\/(\d+)/i);
  const digits = (urlMatch?.[1] ?? trimmed).replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  return trimmed;
}

interface WhatsappOption {
  key: string;
  label: string;
  href: string;
  display: string;
}

interface FooterLinkProps extends React.ComponentProps<typeof Link> {
  children: React.ReactNode;
}

function FooterLink({ href, onClick, children, ...props }: FooterLinkProps) {
  const pathname = usePathname();

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented) return;

    if (typeof window !== "undefined") {
      const hrefStr = typeof href === "string" ? href : href.pathname || "";
      const targetPath = hrefStr.split("?")[0].split("#")[0];
      const normalizePath = (p: string) => (p.length > 1 && p.endsWith("/") ? p.slice(0, -1) : p);

      if (normalizePath(pathname || "") === normalizePath(targetPath)) {
        e.preventDefault();
        window.scrollTo({ top: 0, behavior: "smooth" });
        document.documentElement.scrollTo?.({ top: 0, behavior: "smooth" });
        document.body.scrollTo?.({ top: 0, behavior: "smooth" });
      } else {
        window.scrollTo({ top: 0, behavior: "instant" });
      }
    }
  };

  return (
    <Link href={href} onClick={handleClick} scroll={true} {...props}>
      {children}
    </Link>
  );
}

export function Footer() {
  const [isContactModalOpen, setIsContactModalOpen] = React.useState(false);
  const [isWhatsappModalOpen, setIsWhatsappModalOpen] = React.useState(false);

  const { data: company } = useCustomerCompany();
  const { data: headerMenu = [], isLoading: isMenuLoading } = useHeaderMenu();

  const topShopLinks = React.useMemo(
    () =>
      headerMenu
        .filter((item) => item.link !== "/products" && item.link !== "/offers")
        .slice(0, 4)
        .map((item) => ({
          id: item.id,
          label: item.label,
          href: buildHeaderItemHref(item),
        })),
    [headerMenu]
  );

  const companyName = company?.companyName?.trim() || "Zellora";
  const supportEmail = company?.email?.trim() || "support@zellora.in";
  const socialLinks = company?.socialLinks;

  const whatsappLink = React.useMemo(
    () =>
      normalizeWhatsappHref(socialLinks?.whatsapp) ??
      normalizeWhatsappHref(company?.phone || "8838972425")!,
    [company?.phone, socialLinks?.whatsapp]
  );

  const whatsappOptions = React.useMemo<WhatsappOption[]>(() => {
    const entries: Array<{ key: string; label: string; raw?: string | null }> = [
      { key: "support", label: "Support Desk", raw: socialLinks?.whatsapp },
      { key: "secondary", label: "Alternate Number", raw: socialLinks?.whatsappSecondary },
    ];
    const seen = new Set<string>();
    const options: WhatsappOption[] = [];
    for (const entry of entries) {
      const href = normalizeWhatsappHref(entry.raw);
      if (!href || seen.has(href)) continue;
      seen.add(href);
      options.push({
        key: entry.key,
        label: entry.label,
        href,
        display: formatWhatsappDisplay(entry.raw),
      });
    }
    return options;
  }, [socialLinks?.whatsapp, socialLinks?.whatsappSecondary]);

  const resolvedSocialPlatforms = React.useMemo(() => {
    const linkByPlatform: Record<string, string | null> = {
      facebook: normalizeHttpUrl(socialLinks?.facebook),
      instagram: normalizeHttpUrl(socialLinks?.instagram),
      youtube: normalizeHttpUrl(socialLinks?.youtube),
      whatsapp: whatsappOptions[0]?.href ?? null,
    };

    const list: Array<{
      name: string;
      label: string;
      icon: string | null;
      bgClass: string;
      href: string;
    }> = [];

    for (const platform of SOCIAL_PLATFORMS) {
      const targetHref = linkByPlatform[platform.name] ?? null;
      if (targetHref) {
        list.push({
          name: platform.name,
          label: platform.label,
          icon: platform.icon,
          bgClass: platform.bgClass,
          href: targetHref,
        });
      }
    }

    const twitterUrl = normalizeHttpUrl(socialLinks?.twitter);
    if (twitterUrl) {
      list.push({
        name: "twitter",
        label: "X (Twitter)",
        icon: null,
        bgClass: "bg-black hover:bg-neutral-800 shadow-sm shadow-black/25",
        href: twitterUrl,
      });
    }

    return list;
  }, [socialLinks, whatsappOptions]);

  return (
    <footer className="w-full bg-white border-t border-theme-border">
      {/* Main footer columns */}
      <div className="w-full max-w-[1400px] 2xl:max-w-[1600px] 3xl:max-w-[1800px] mx-auto px-4 sm:px-6 md:px-8 py-12">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-5">
          {/* Brand */}
          <div className="sm:col-span-2 lg:col-span-1">
            <FooterLink href="/" className="inline-flex items-center gap-2 select-none group">
              <Image
                src={LOGOS.logo}
                alt="Zellora logo"
                width={100}
                height={100}
                className="h-8 sm:h-9 w-auto aspect-square object-contain group-hover:scale-105 transition-transform duration-300 shrink-0"
              />
              <Image
                src={LOGOS.title}
                alt="Zellora"
                width={160}
                height={48}
                className="h-7 sm:h-8 w-auto object-contain group-hover:scale-105 transition-transform duration-300 shrink-0"
              />
            </FooterLink>
            <p className="mt-4 text-sm text-theme-text-subtle leading-relaxed">
              Shop smarter. Shop better. Quality essentials and contemporary lifestyle picks
              for every day.
            </p>
            <div className="mt-4 flex items-center gap-2 text-xs font-semibold text-theme-text-subtle">
              <ShieldCheck className="h-4 w-4 text-theme-primary" />
              100% Authentic Products
            </div>
          </div>

          {/* Shop */}
          <div>
            <h4 className="font-bold text-theme-text-primary">Shop</h4>
            <ul className="mt-4 space-y-2.5 text-sm text-theme-text-subtle">
              {isMenuLoading && headerMenu.length === 0
                ? Array.from({ length: 4 }).map((_, idx) => (
                    <li key={`footer-menu-skel-${idx}`}>
                      <span className="inline-block h-4 w-28 rounded bg-neutral-100 animate-pulse" />
                    </li>
                  ))
                : topShopLinks.map((link) => (
                    <li key={link.id}>
                      <FooterLink
                        href={link.href}
                        className="hover:text-theme-primary transition-colors"
                      >
                        {link.label}
                      </FooterLink>
                    </li>
                  ))}
              {SHOP_EXTRA_LINKS.map((link) => (
                <li key={link.label}>
                  <FooterLink href={link.href} className="hover:text-theme-primary transition-colors">
                    {link.label}
                  </FooterLink>
                </li>
              ))}
            </ul>
          </div>

          {/* Customer Service */}
          <div>
            <h4 className="font-bold text-theme-text-primary">Customer Service</h4>
            <ul className="mt-4 space-y-2.5 text-sm text-theme-text-subtle">
              <li>
                <button
                  type="button"
                  onClick={() => setIsContactModalOpen(true)}
                  className="hover:text-theme-primary transition-colors text-left cursor-pointer"
                >
                  Contact Us
                </button>
              </li>
              <li>
                <FooterLink href="/orders" className="hover:text-theme-primary transition-colors">
                  Track Order
                </FooterLink>
              </li>
              <li>
                <FooterLink href="/bulk-order" className="hover:text-theme-primary transition-colors">
                  Bulk Orders
                </FooterLink>
              </li>
              <li>
                <FooterLink href="/return-refund-policy" className="hover:text-theme-primary transition-colors">
                  Returns &amp; Refunds
                </FooterLink>
              </li>
              <li>
                <FooterLink href="/faqs" className="hover:text-theme-primary transition-colors">
                  Help &amp; FAQs
                </FooterLink>
              </li>
              <li>
                <a
                  href={whatsappLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-theme-primary font-medium hover:text-theme-primary-hover transition-colors"
                >
                  WhatsApp Support
                </a>
              </li>
            </ul>
          </div>

          {/* Policies & Legal */}
          <div>
            <h4 className="font-bold text-theme-text-primary">Policies &amp; Legal</h4>
            <ul className="mt-4 space-y-2.5 text-sm text-theme-text-subtle">
              {POLICY_LINKS.map((link) => (
                <li key={link.label}>
                  <FooterLink href={link.href} className="hover:text-theme-primary transition-colors">
                    {link.label}
                  </FooterLink>
                </li>
              ))}
            </ul>
          </div>

          {/* Connect */}
          <div>
            <h4 className="font-bold text-theme-text-primary">Connect With Us</h4>
            {resolvedSocialPlatforms.length > 0 && (
              <>
                <p className="mt-2 text-xs text-theme-text-subtle">
                  Follow our official channels for new arrivals &amp; exclusive offers.
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  {resolvedSocialPlatforms.map((item) => {
                    const iconClassName = cn(
                      "inline-flex h-9 w-9 shrink-0 aspect-square items-center justify-center rounded-full p-0 text-white transition-all duration-200 hover:scale-110 cursor-pointer",
                      item.bgClass
                    );
                    const iconContent = item.icon ? (
                      <Image
                        src={item.icon}
                        alt={item.label}
                        width={17}
                        height={17}
                        className="h-[17px] w-[17px] shrink-0 object-contain"
                      />
                    ) : (
                      <svg className="w-3.5 h-3.5 shrink-0 fill-current text-white" viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                      </svg>
                    );

                    if (item.name === "whatsapp" && whatsappOptions.length > 1) {
                      return (
                        <button
                          key={item.name}
                          type="button"
                          onClick={() => setIsWhatsappModalOpen(true)}
                          aria-label={`Connect with ${companyName} on WhatsApp`}
                          className={iconClassName}
                        >
                          {iconContent}
                        </button>
                      );
                    }

                    return (
                      <a
                        key={item.name}
                        href={item.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Follow ${companyName} on ${item.label}`}
                        className={iconClassName}
                      >
                        {iconContent}
                      </a>
                    );
                  })}
                </div>
              </>
            )}
            <div className={resolvedSocialPlatforms.length > 0 ? "mt-5 space-y-2 text-xs text-theme-text-subtle" : "mt-3 space-y-2 text-xs text-theme-text-subtle"}>
              <p className="font-semibold text-theme-text-primary">Customer Support</p>
              <div className="space-y-1.5">
                <p>
                  <span className="text-theme-text-muted">General Enquiries: </span>
                  <a href={`mailto:${supportEmail}`} className="font-medium text-theme-primary hover:underline transition-colors">
                    {supportEmail}
                  </a>
                </p>
                <p>
                  <span className="text-theme-text-muted">Order Queries: </span>
                  <a href={buildOrderCareMailto()} className="font-medium text-theme-primary hover:underline transition-colors">
                    {ORDER_CARE_EMAIL}
                  </a>
                </p>
              </div>
              <p>Mon – Sun: 10:00 AM – 6:00 PM</p>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom bar */}
      <div className="border-t border-theme-border">
        <div className="w-full max-w-[1400px] 2xl:max-w-[1600px] 3xl:max-w-[1800px] mx-auto px-4 sm:px-6 md:px-8 py-5 flex items-center justify-center text-center text-xs text-theme-text-subtle">
          <p>
            Copyright © {new Date().getFullYear()} {companyName}. All Rights Reserved.
          </p>
        </div>
      </div>

      <ContactFormModal
        open={isContactModalOpen}
        onClose={() => setIsContactModalOpen(false)}
      />

      <Modal
        open={isWhatsappModalOpen}
        onClose={() => setIsWhatsappModalOpen(false)}
        title={
          <span className="flex items-center gap-2.5 pr-6">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#25D366]">
              <Image
                src={ICONS.whatsapp1}
                alt="WhatsApp"
                width={17}
                height={17}
                className="h-[17px] w-[17px] object-contain"
              />
            </span>
            <span>Chat on WhatsApp</span>
          </span>
        }
        description={`Select a ${companyName} WhatsApp number to start a conversation.`}
        className="max-w-sm"
      >
        <div className="space-y-2.5 pt-1">
          {whatsappOptions.map((option, idx) => (
            <a
              key={option.key}
              href={option.href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setIsWhatsappModalOpen(false)}
              className="group flex items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-neutral-50/70 px-4 py-3 transition-all hover:border-[#25D366] hover:bg-[#25D366]/5"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#25D366] text-white shadow-sm shadow-green-500/20">
                  <Image
                    src={ICONS.whatsapp1}
                    alt=""
                    width={17}
                    height={17}
                    className="h-[17px] w-[17px] object-contain"
                  />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-neutral-900 truncate">
                      {option.display}
                    </span>
                    {idx === 0 && (
                      <span className="inline-flex items-center rounded-full bg-[#25D366]/15 px-2 py-0.5 text-[10px] font-semibold text-[#15803d]">
                        Support
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-neutral-500">{option.label}</p>
                </div>
              </div>
              <ArrowUpRight className="h-4 w-4 shrink-0 text-neutral-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#15803d]" />
            </a>
          ))}
        </div>
      </Modal>
    </footer>
  );
}

export default Footer;
