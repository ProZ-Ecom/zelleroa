"use client";

import { useState, useMemo, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Package,
  FolderTree,
  Tag,
  ShoppingCart,
  Users,
  Shield,
  BarChart3,
  MessageCircle,
  Megaphone,
  Settings,
  LogOut,
  ChevronRight,
  ChevronLeft,
  Image as ImageIcon,
  BookOpen,
  Truck,
  Star,
  Crown,
  Receipt,
  Hash,
  type LucideIcon,
  Ruler,
  Shapes,
  Palette,
  UserCheck,
  Mail,
  PackagePlus,
  HelpCircle,
  Menu,
  Wallet,
  Percent,
  Handshake,
  Warehouse,
  History,
  Building2,
  ClipboardList,
  SlidersHorizontal,
  Store,
  ShoppingBag,
  Undo2,
  IndianRupee,
} from "lucide-react";
import { cn, getInitials } from "@/lib/utils";
import { APP_NAME } from "@/lib/constants";
import { useSession } from "next-auth/react";
import { useLogout } from "@/features/auth/hooks/use-auth-mutations";
import { Drawer } from "@/components/common/drawer";
import { LogoutConfirmDialog } from "@/components/common/LogoutConfirmDialog";
import { useAdminAccess } from "@/features/access";
import { permissionForAdminPath } from "@/lib/permissions/admin-routes";
import { isWhatsAppModuleEnabled } from "@/lib/whatsapp/whatsapp-config";

interface SidebarItem {
  label: string;
  href: string;
  icon: LucideIcon;
  children?: SidebarItem[];
  section?: string;
}

const sidebarItems: SidebarItem[] = [
  { label: "Dashboard", href: "/admin/dashboard", icon: LayoutDashboard },
  {
    label: "Sales",
    href: "/admin/dashboard/sales",
    icon: ShoppingCart,
    section: "Operations",
    children: [
      { label: "Orders", href: "/admin/dashboard/orders", icon: ShoppingCart },
      { label: "POS Sales", href: "/admin/dashboard/orders/pos", icon: Store },
      { label: "Return Requests", href: "/admin/dashboard/orders/returns", icon: Undo2 },
      { label: "Bulk Orders", href: "/admin/dashboard/bulk-orders", icon: PackagePlus },
      { label: "Customers", href: "/admin/dashboard/customers", icon: Users },
      { label: "Deliveries", href: "/admin/dashboard/delivery", icon: Truck },
    ],
  },
  {
    label: "Counter (POS)",
    href: "/admin/dashboard/pos",
    icon: Store,
    section: "Operations",
    children: [
      { label: "Billing", href: "/admin/dashboard/pos", icon: Store },
      // { label: "Purchases", href: "/admin/dashboard/pos/purchases", icon: ShoppingBag },
      { label: "Shifts", href: "/admin/dashboard/pos/shifts", icon: Wallet },
    ],
  },
  {
    label: "Catalog",
    href: "/admin/dashboard/catalog",
    icon: Package,
    children: [
      { label: "Categories", href: "/admin/dashboard/categories", icon: FolderTree },
      { label: "Header Menu", href: "/admin/dashboard/header-menu", icon: Menu },
      { label: "Tags", href: "/admin/dashboard/tags", icon: Tag },
      { label: "Products", href: "/admin/dashboard/products", icon: Package },
      { label: "Models (Styles)", href: "/admin/dashboard/styles", icon: Shapes },
      { label: "Variants", href: "/admin/dashboard/variants", icon: Palette },
      { label: "Brands", href: "/admin/dashboard/brands", icon: Crown },
      { label: "Attributes", href: "/admin/dashboard/attributes", icon: Tag },
      { label: "Units", href: "/admin/dashboard/units", icon: Ruler },
      { label: "Reviews", href: "/admin/dashboard/reviews", icon: Star },
    ],
  },
  {
    label: "Inventory",
    href: "/admin/dashboard/inventory",
    icon: Warehouse,
    children: [
      { label: "Dashboard", href: "/admin/dashboard/inventory", icon: LayoutDashboard },
      { label: "Current Stock", href: "/admin/dashboard/inventory/stock", icon: Warehouse },
      { label: "Pricing", href: "/admin/dashboard/inventory/pricing", icon: Tag },
      { label: "Valuation & Margin", href: "/admin/dashboard/inventory/valuation", icon: IndianRupee },
      { label: "Vendors", href: "/admin/dashboard/vendors", icon: Building2 },
      { label: "Purchases", href: "/admin/dashboard/purchase-orders", icon: ClipboardList },
      { label: "Purchase Returns", href: "/admin/dashboard/purchase-returns", icon: Undo2 },
      { label: "Stock Movements", href: "/admin/dashboard/inventory/movements", icon: History },
      { label: "Stock Adjustment", href: "/admin/dashboard/inventory/adjustment", icon: SlidersHorizontal },
    ],
  },
  {
    label: "Tax & Compliance",
    href: "/admin/dashboard/tax-compliance",
    icon: Receipt,
    children: [
      { label: "GST Rates", href: "/admin/dashboard/gst-rates", icon: Receipt },
      { label: "HSN Codes", href: "/admin/dashboard/hsn-codes", icon: Hash },
    ],
  },
  {
    label: "Marketing",
    href: "/admin/dashboard/marketing",
    icon: Tag,
    children: [
      { label: "Coupons", href: "/admin/dashboard/coupons", icon: Tag },
      { label: "Offers", href: "/admin/dashboard/offers", icon: Star },
      { label: "Banners", href: "/admin/dashboard/banners", icon: ImageIcon },
      { label: "Newsletter", href: "/admin/dashboard/newsletter", icon: Mail },
    ],
  },
  {
    label: "CMS",
    href: "/admin/dashboard/cms",
    icon: BookOpen,
    children: [
      { label: "Blogs", href: "/admin/dashboard/blogs", icon: BookOpen },
      { label: "FAQs", href: "/admin/dashboard/faqs", icon: HelpCircle },
      { label: "Contact List", href: "/admin/dashboard/contacts", icon: Mail },
    ],
  },
  {
    label: "Sales Partners",
    href: "/admin/dashboard/agents-menu",
    icon: Handshake,
    children: [
      { label: "Sales Partners", href: "/admin/dashboard/agents", icon: UserCheck },
      { label: "Commission Rates", href: "/admin/dashboard/commission-rates", icon: Percent },
      { label: "Commissions", href: "/admin/dashboard/commissions", icon: Receipt },
      { label: "Payouts", href: "/admin/dashboard/agent-payouts", icon: Wallet },
      { label: "Commission Reports", href: "/admin/dashboard/commission-reports", icon: BarChart3 },
    ],
  },
  {
    label: "Team & Access",
    href: "/admin/dashboard/team-access",
    icon: Shield,
    section: "Administration",
    children: [
      { label: "Staff", href: "/admin/dashboard/staff", icon: UserCheck },
      { label: "Users", href: "/admin/dashboard/users", icon: Users },
      { label: "Roles", href: "/admin/dashboard/roles", icon: Shield },
      { label: "Permissions", href: "/admin/dashboard/permissions", icon: Shield },
    ],
  },
  { label: "Reports", href: "/admin/dashboard/reports", icon: BarChart3 },
  {
    label: "WhatsApp",
    href: "/admin/dashboard/whatsapp",
    icon: MessageCircle,
    children: [
      { label: "Overview", href: "/admin/dashboard/whatsapp", icon: LayoutDashboard },
      { label: "Campaigns", href: "/admin/dashboard/whatsapp/campaigns", icon: Megaphone },
      { label: "Templates", href: "/admin/dashboard/whatsapp/templates", icon: Tag },
      { label: "Reports", href: "/admin/dashboard/whatsapp/reports", icon: BarChart3 },
    ],
  },
  { label: "Settings", href: "/admin/dashboard/settings", icon: Settings },
];

const activeRowClasses =
  "relative bg-white text-secondary-600 shadow-sm ring-1 ring-black/[0.04] before:absolute before:left-0 before:top-1/2 before:h-5 before:w-[3px] before:-translate-y-1/2 before:rounded-r-full before:bg-secondary-600";
const inactiveRowClasses = "text-neutral-600 hover:bg-white/60 hover:text-neutral-900";

function IconChip({
  icon: Icon,
  active,
  size = "h-4 w-4",
  chipSize = "h-7 w-7",
}: {
  icon: LucideIcon;
  active: boolean;
  size?: string;
  chipSize?: string;
}) {
  return (
    <span
      className={cn(
        "flex flex-shrink-0 items-center justify-center rounded-md transition-all duration-200",
        chipSize,
        active
          ? "bg-secondary-600 text-white shadow-sm"
          : "text-neutral-500 group-hover:bg-black/[0.04] group-hover:text-neutral-700"
      )}
    >
      <Icon className={size} />
    </span>
  );
}

function isChildActive(childHref: string, allSiblings: SidebarItem[], currentPath: string): boolean {
  if (currentPath === childHref) return true;
  if (currentPath.startsWith(childHref + "/") || currentPath.startsWith(childHref + "?")) {
    const moreSpecificSibling = allSiblings.some(
      (s) =>
        s.href !== childHref &&
        s.href.length > childHref.length &&
        (currentPath === s.href || currentPath.startsWith(s.href + "/") || currentPath.startsWith(s.href + "?"))
    );
    return !moreSpecificSibling;
  }
  return false;
}

function SidebarItemComponent({
  item,
  pathname,
  onNavigate,
  collapsed,
  onExpandSidebar,
}: {
  item: SidebarItem;
  pathname: string;
  onNavigate?: () => void;
  collapsed?: boolean;
  onExpandSidebar?: () => void;
}) {
  const hasChildren = Boolean(item.children && item.children.length > 0);

  const isParentActive = hasChildren && item.children
    ? item.children.some((child) => isChildActive(child.href, item.children!, pathname))
    : pathname === item.href || (item.href !== "/admin/dashboard" && (pathname.startsWith(item.href + "/") || pathname.startsWith(item.href + "?")));

  const [isOpen, setIsOpen] = useState(() => {
    if (item.children) {
      return item.children.some((child) => isChildActive(child.href, item.children!, pathname));
    }
    return false;
  });

  useEffect(() => {
    if (hasChildren && item.children) {
      const active = item.children.some((child) => isChildActive(child.href, item.children!, pathname));
      if (active) {
        setIsOpen(true);
      }
    }
  }, [pathname, hasChildren, item.children]);

  const isActive = isParentActive;

  if (hasChildren) {
    if (collapsed) {
      return (
        <button
          title={item.label}
          onClick={() => {
            onExpandSidebar?.();
            setIsOpen(true);
          }}
          className={cn(
            "group flex w-full items-center justify-center rounded-lg py-2 transition-all duration-200 cursor-pointer",
            isActive ? activeRowClasses : inactiveRowClasses
          )}
        >
          <IconChip icon={item.icon} active={isActive} />
        </button>
      );
    }

    return (
      <div>
        <button
          onClick={() => setIsOpen(!isOpen)}
          className={cn(
            "group flex w-full items-center gap-2.5 rounded-lg py-2 pl-2 pr-3 text-sm font-medium transition-all duration-200 cursor-pointer",
            isActive ? activeRowClasses : inactiveRowClasses
          )}
        >
          <IconChip icon={item.icon} active={isActive} />
          <span className={cn("flex-1 text-left", isActive && "font-semibold")}>{item.label}</span>
          <ChevronRight
            className={cn(
              "h-4 w-4 flex-shrink-0 transition-transform duration-200",
              isOpen && "rotate-90"
            )}
          />
        </button>
        {isOpen && (
          <div className="mt-1 ml-[1.15rem] space-y-0.5 border-l border-neutral-300/70 pl-3">
            {item.children &&
              item.children.map((child) => {
                const childActive = isChildActive(child.href, item.children || [], pathname);
                return (
                  <Link
                    key={child.href}
                    href={child.href}
                    onClick={onNavigate}
                    className={cn(
                      "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-all duration-200",
                      childActive
                        ? "bg-white text-secondary-600 font-medium shadow-sm ring-1 ring-black/[0.04]"
                        : "text-neutral-600 hover:bg-white/60 hover:text-neutral-900 hover:translate-x-0.5"
                    )}
                  >
                    <child.icon className="h-3.5 w-3.5 flex-shrink-0" />
                    {child.label}
                  </Link>
                );
              })}
          </div>
        )}
      </div>
    );
  }

  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      title={collapsed ? item.label : undefined}
      className={cn(
        "group flex items-center gap-2.5 rounded-lg py-2 text-sm font-medium transition-all duration-200",
        collapsed ? "justify-center px-0" : "pl-2 pr-3",
        isActive ? activeRowClasses : inactiveRowClasses
      )}
    >
      <IconChip icon={item.icon} active={isActive} />
      {!collapsed && <span className={isActive ? "font-semibold" : undefined}>{item.label}</span>}
    </Link>
  );
}

function SidebarBrand({ collapsed }: { collapsed?: boolean }) {
  return (
    <div className={cn("flex items-center gap-3", collapsed && "justify-center")}>
      <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-secondary-900 p-1 shadow-sm ring-1 ring-black/[0.06]">
        <Image
          src="/logo-mark.png"
          alt="Zellora"
          width={64}
          height={64}
          className="h-full w-full object-contain"
        />
      </span>
      {!collapsed && (
        <span className="flex flex-col">
          <span className="font-hanken text-secondary-600 text-base font-bold">
            {APP_NAME} Admin
          </span>
          <span className="text-xs text-neutral-500">Enterprise management</span>
        </span>
      )}
    </div>
  );
}

function SidebarNavigation({
  pathname,
  onNavigate,
  collapsed,
  onExpandSidebar,
}: {
  pathname: string;
  onNavigate?: () => void;
  collapsed?: boolean;
  onExpandSidebar?: () => void;
}) {
  const { data: session } = useSession();
  const userRole = (session?.user as { role?: string })?.role;
  const isStaff = userRole === "STAFF";
  const { access } = useAdminAccess();

  // A link is shown only when the role holds the permission that screen needs; a group is
  // shown only when at least one of its links survives. The permission comes from the same
  // table the page guard uses, so the sidebar can never offer a page that then refuses.
  const navigationItems = useMemo(() => {
    const isWhatsAppEnabled = isWhatsAppModuleEnabled();
    const canOpen = (href: string) => {
      if (access.isOwner) return true;
      const required = permissionForAdminPath(href);
      return !required || access.permissions.includes(required);
    };

    return sidebarItems
      .map((item) => {
        if (
          item.href === "/admin/dashboard/whatsapp" ||
          item.href.startsWith("/admin/dashboard/whatsapp")
        ) {
          if (!isWhatsAppEnabled) return null;
        }

        if (!item.children) return canOpen(item.href) ? item : null;
        const filteredChildren = item.children.filter((child) => {
          if (child.href === "/admin/dashboard/delivery") {
            return isStaff && canOpen(child.href);
          }
          if (child.href === "/admin/dashboard/orders") {
            return !isStaff && canOpen(child.href);
          }
          if (child.href.startsWith("/admin/dashboard/whatsapp")) {
            return isWhatsAppEnabled && canOpen(child.href);
          }
          return canOpen(child.href);
        });
        return filteredChildren.length > 0 ? { ...item, children: filteredChildren } : null;
      })
      .filter((item): item is SidebarItem => item !== null);
  }, [isStaff, access]);

  return (
    <nav className="relative flex-1 min-h-0 space-y-0.5 overflow-y-auto overflow-x-hidden scrollbar-sidebar px-3 pt-2 pb-6">
      {navigationItems.map((item) => (
        <div key={item.href}>
          {item.section &&
            (collapsed ? (
              <div className="my-2.5 border-t border-neutral-300/60" />
            ) : (
              <p className="mt-4 mb-1.5 px-2.5 text-[10px] font-semibold tracking-wider text-neutral-500/80 uppercase">
                {item.section}
              </p>
            ))}
          <SidebarItemComponent
            item={item}
            pathname={pathname}
            onNavigate={onNavigate}
            collapsed={collapsed}
            onExpandSidebar={onExpandSidebar}
          />
        </div>
      ))}
    </nav>
  );
}

function SidebarFooter({ collapsed }: { collapsed?: boolean }) {
  const { data: session } = useSession();
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const name = session?.user?.name || "Admin";
  const role = (session?.user as { role?: string })?.role;
  const roleLabel = role ? role.charAt(0) + role.slice(1).toLowerCase() : "Administrator";

  const logout = useLogout("/admin/login");
  const handleLogout = () => {
    setShowLogoutConfirm(true);
  };

  const actionBase =
    "group flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-medium text-neutral-600 transition-all duration-200 hover:bg-white hover:text-secondary-600 hover:shadow-sm";

  return (
    <div className="border-t border-neutral-300/70 bg-secondary-100/80 p-3">
      {!collapsed && (
        <div className="mb-2 flex items-center gap-2.5 rounded-xl bg-white px-2.5 py-2 shadow-sm ring-1 ring-black/[0.04]">
          <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-secondary-600 text-xs font-semibold text-white ring-2 ring-white">
            {getInitials(name)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-neutral-800">{name}</p>
            <p className="truncate text-xs text-neutral-500">{roleLabel}</p>
          </div>
        </div>
      )}
      <div className={cn("gap-1", collapsed ? "flex flex-col" : "grid grid-cols-2")}>
        {/* Navigate in the same browser tab (no target="_blank") so Chrome/Edge PWA link capturing doesn't launch the standalone app window. */}
        <Link
          href="/"
          prefetch={false}
          title="View Store"
          className={actionBase}
        >
          <Store className="h-4 w-4 flex-shrink-0" />
          {!collapsed && "View Store"}
        </Link>
        <button
          onClick={handleLogout}
          disabled={logout.isPending}
          title="Logout"
          className={cn(actionBase, "cursor-pointer hover:text-red-600 disabled:opacity-60")}
        >
          <LogOut className="h-4 w-4 flex-shrink-0 transition-transform duration-200 group-hover:-translate-x-0.5" />
          {!collapsed && "Logout"}
        </button>
      </div>

      <LogoutConfirmDialog
        open={showLogoutConfirm}
        onClose={() => setShowLogoutConfirm(false)}
        onConfirm={() => logout.mutate()}
        isLoading={logout.isPending}
      />
    </div>
  );
}

interface AdminSidebarProps {
  mobileOpen: boolean;
  onMobileClose: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
}

function AdminSidebar({
  mobileOpen,
  onMobileClose,
  collapsed,
  onToggleCollapse,
}: AdminSidebarProps) {
  const pathname = usePathname();

  return (
    <>
      <Drawer
        open={mobileOpen}
        onClose={onMobileClose}
        side="left"
        title={<SidebarBrand />}
        className="w-[280px] max-w-[calc(100vw-2rem)] bg-neutral-50"
      >
        <div className="flex h-full min-h-0 flex-col">
          <SidebarNavigation pathname={pathname} onNavigate={onMobileClose} />
          <SidebarFooter />
        </div>
      </Drawer>
      <aside
        className={cn(
          "relative hidden h-screen h-[100dvh] flex-col border-r border-neutral-300/80 bg-secondary-100 shadow-[2px_0_12px_-4px_rgba(0,0,0,0.06)] transition-[width] duration-200 lg:flex",
          collapsed ? "w-20" : "w-64"
        )}
      >
        <button
          onClick={onToggleCollapse}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="absolute top-20 -right-3 z-10 flex h-6 w-6 items-center justify-center rounded-full border border-neutral-300 bg-white text-neutral-500 shadow-sm transition-all duration-200 hover:scale-110 hover:text-secondary-600 hover:shadow-md cursor-pointer"
        >
          <ChevronLeft
            className={cn("h-3.5 w-3.5 transition-transform duration-200", collapsed && "rotate-180")}
          />
        </button>
        <div
          className={cn(
            "border-b border-neutral-300/60 p-5 pb-4",
            collapsed && "flex justify-center px-3"
          )}
        >
          <Link href="/admin/dashboard" className="rounded-lg">
            <SidebarBrand collapsed={collapsed} />
          </Link>
        </div>
        <SidebarNavigation
          pathname={pathname}
          collapsed={collapsed}
          onExpandSidebar={onToggleCollapse}
        />
        <SidebarFooter collapsed={collapsed} />
      </aside>
    </>
  );
}

export { AdminSidebar };
