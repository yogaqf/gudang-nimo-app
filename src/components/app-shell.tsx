"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTransition, type ReactNode } from "react";
import {
  ArrowLeftRight,
  Bell,
  Boxes,
  Building2,
  ChevronDown,
  ClipboardList,
  FileBarChart,
  LayoutDashboard,
  Loader2,
  LogOut,
  Package,
  PackageCheck,
  Receipt,
  RotateCcw,
  ScrollText,
  ShoppingCart,
  Store,
  TriangleAlert,
  Truck,
  UserRound,
  Users,
  Warehouse,
  type LucideIcon,
} from "lucide-react";

import { ThemeToggle } from "@/components/theme-toggle";
import { useCartOptional } from "@/components/staff/cart-provider";
import {
  Avatar,
  AvatarFallback,
} from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { logoutAction } from "@/lib/auth/actions";
import { getInitials, ROLE_LABEL } from "@/lib/auth/roles";
import type { SessionUser } from "@/lib/auth/types";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/lib/notifications/actions";
import type { NotificationItem } from "@/lib/notifications/types";
import { cn } from "@/lib/utils";
import type { NotificationKind, Role } from "@/lib/types";

interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  exact?: boolean;
  action?: "cart";
}

const NAV: Record<Role, { label: string; home: string; items: NavItem[] }> = {
  admin: {
    label: "Operasional",
    home: "/admin",
    items: [
      { label: "Dashboard", href: "/admin", icon: LayoutDashboard, exact: true },
      { label: "Katalog Produk", href: "/admin/products", icon: Package },
      { label: "Persediaan", href: "/admin/inventory", icon: Boxes },
      { label: "Pembelian", href: "/admin/purchases", icon: Receipt },
      { label: "Store Request", href: "/admin/store-requests", icon: ClipboardList },
      { label: "Peminjaman", href: "/admin/borrowing", icon: ArrowLeftRight },
      { label: "Laporan", href: "/admin/reports", icon: FileBarChart },
      { label: "Property", href: "/admin/properties", icon: Building2 },
      { label: "Supplier", href: "/admin/suppliers", icon: Truck },
      { label: "Pengguna", href: "/admin/users", icon: Users },
      { label: "Audit Trail", href: "/admin/audit-trail", icon: ScrollText },
    ],
  },
  finance: {
    label: "Finance",
    home: "/finance",
    items: [
      { label: "Dashboard", href: "/finance", icon: LayoutDashboard, exact: true },
      { label: "Katalog Produk", href: "/finance/products", icon: Package },
      { label: "Persediaan", href: "/finance/inventory", icon: Boxes },
      { label: "Pembelian", href: "/finance/purchases", icon: Receipt },
      { label: "Persetujuan SR", href: "/finance/store-requests", icon: ClipboardList },
      { label: "Peminjaman", href: "/finance/borrowing", icon: ArrowLeftRight },
      { label: "Laporan", href: "/finance/reports", icon: FileBarChart },
      { label: "Property", href: "/finance/properties", icon: Building2 },
      { label: "Supplier", href: "/finance/suppliers", icon: Truck },
      { label: "Pengguna", href: "/finance/users", icon: Users },
      { label: "Audit Trail", href: "/finance/audit-trail", icon: ScrollText },
    ],
  },
  staff: {
    label: "Menu Staff",
    home: "/staff",
    items: [
      { label: "Katalog Produk", href: "/staff", icon: Store, exact: true },
      { label: "Keranjang", href: "#keranjang", icon: ShoppingCart, action: "cart" },
      { label: "Riwayat Store Request", href: "/staff/requests", icon: ClipboardList },
      { label: "Profil", href: "/staff/profile", icon: UserRound },
    ],
  },
};

const NOTIFICATION_STYLE: Record<NotificationKind, { icon: LucideIcon; className: string }> = {
  sr: {
    icon: ClipboardList,
    className: "bg-blue-100 text-blue-600 dark:bg-blue-950 dark:text-blue-400",
  },
  stock: {
    icon: TriangleAlert,
    className: "bg-amber-100 text-amber-600 dark:bg-amber-950 dark:text-amber-400",
  },
  borrow: {
    icon: ArrowLeftRight,
    className: "bg-violet-100 text-violet-600 dark:bg-violet-950 dark:text-violet-400",
  },
  return: {
    icon: RotateCcw,
    className: "bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400",
  },
  pickup: {
    icon: PackageCheck,
    className: "bg-sky-100 text-sky-600 dark:bg-sky-950 dark:text-sky-400",
  },
};

function isItemActive(item: NavItem, pathname: string): boolean {
  if (item.action) return false;
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

const PAGE_TITLES: Record<string, string> = {
  "/admin": "Dashboard Operasional",
  "/finance": "Dashboard Finance",
};

function getPageTitle(role: Role, pathname: string): string {
  return (
    PAGE_TITLES[pathname] ??
    NAV[role].items.find(
      (item) => !item.action && isItemActive(item, pathname),
    )?.label ??
    NAV[role].items.find((item) => pathname.startsWith(item.href))?.label ??
    "Dashboard"
  );
}

export function AppShell({
  role,
  user,
  notifications = [],
  children,
}: {
  role: Role;
  user: SessionUser;
  notifications?: NotificationItem[];
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const nav = NAV[role];
  const cart = useCartOptional();
  const cartCount = role === "staff" ? (cart?.totalItems ?? 0) : 0;
  const [isLoggingOut, startLogoutTransition] = useTransition();
  const [isNotifPending, startNotifTransition] = useTransition();
  const unreadCount = notifications.filter((item) => !item.isRead).length;
  const pageTitle = getPageTitle(role, pathname);

  const roleLabel = ROLE_LABEL[user.role];
  const initials = getInitials(user.name);
  const workspace =
    user.role === "staff"
      ? (user.department ?? "Staff Departemen")
      : user.role === "admin"
        ? "Operasional"
        : "Finance";

  function handleMarkAllRead() {
    startNotifTransition(async () => {
      await markAllNotificationsReadAction();
      router.refresh();
    });
  }

  function handleClickNotification(notification: NotificationItem) {
    startNotifTransition(async () => {
      if (!notification.isRead) {
        await markNotificationReadAction({ notificationId: notification.id });
      }
      if (notification.link) {
        router.push(notification.link);
      }
      router.refresh();
    });
  }

  function handleLogout() {
    startLogoutTransition(async () => {
      await logoutAction();
    });
  }

  return (
    <SidebarProvider>
      <AppShellSidebar
        nav={nav}
        workspace={workspace}
        pathname={pathname}
        cartCount={cartCount}
        onOpenCart={() => cart?.openCart()}
      />

      <SidebarInset className="min-w-0">
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-2 border-b bg-background/80 px-3 backdrop-blur-md sm:px-4">
          <SidebarTrigger className="-ml-1" />
          <Separator orientation="vertical" className="mr-1 h-4!" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{pageTitle}</p>
            <p className="hidden truncate text-xs text-muted-foreground sm:block">
              {roleLabel} ·{" "}
              {role === "staff"
                ? (user.propertyName ?? "Property belum diatur")
                : user.name}
            </p>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5">
            {role === "staff" && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 gap-1.5"
                onClick={() => cart?.openCart()}
              >
                <ShoppingCart />
                <span className="hidden lg:inline">Keranjang</span>
                {cartCount > 0 && (
                  <span className="rounded-full bg-primary px-1.5 py-0.5 text-[10px] leading-none font-medium text-primary-foreground">
                    {cartCount}
                  </span>
                )}
              </Button>
            )}

            <Popover>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="relative"
                  aria-label={`Notifikasi (${unreadCount} belum dibaca)`}
                >
                  <Bell className="size-4" />
                  {unreadCount > 0 && (
                    <span className="absolute top-1.5 right-1.5 flex size-2">
                      <span className="absolute inline-flex size-full animate-ping rounded-full bg-red-400 opacity-75" />
                      <span className="relative inline-flex size-2 rounded-full bg-red-500" />
                    </span>
                  )}
                </Button>
              </PopoverTrigger>
              <PopoverContent
                align="end"
                className="w-[min(22rem,calc(100vw-2rem))] gap-0 p-0"
              >
                <div className="flex items-center justify-between gap-2 border-b px-3 py-2.5">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold">Notifikasi</p>
                    {unreadCount > 0 && (
                      <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">
                        {unreadCount} baru
                      </Badge>
                    )}
                  </div>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      disabled={isNotifPending}
                      onClick={handleMarkAllRead}
                      className="text-xs text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
                    >
                      Tandai semua dibaca
                    </button>
                  )}
                </div>
                <div className="max-h-80 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <div className="px-4 py-8 text-center text-xs text-muted-foreground">
                      Belum ada notifikasi.
                    </div>
                  ) : (
                    notifications.map((notification) => {
                      const style = NOTIFICATION_STYLE[notification.kind];
                      const Icon = style.icon;
                      const unread = !notification.isRead;
                      return (
                        <button
                          key={notification.id}
                          type="button"
                          disabled={isNotifPending}
                          onClick={() => handleClickNotification(notification)}
                          className={cn(
                            "flex w-full gap-3 border-b px-3 py-3 text-left transition-colors last:border-b-0 hover:bg-muted/50",
                            unread && "bg-muted/20",
                          )}
                        >
                          <span
                            className={cn(
                              "flex size-8 shrink-0 items-center justify-center rounded-lg",
                              style.className,
                            )}
                          >
                            <Icon className="size-4" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-start justify-between gap-2">
                              <span className="text-sm leading-snug font-medium">
                                {notification.title}
                              </span>
                              {unread && (
                                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-red-500" />
                              )}
                            </span>
                            <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                              {notification.description}
                            </span>
                            <span className="mt-1 block text-[11px] text-muted-foreground/80">
                              {notification.time}
                            </span>
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
                <div className="border-t px-3 py-2 text-center text-[11px] text-muted-foreground">
                  Notifikasi dalam aplikasi · real-time database
                </div>
              </PopoverContent>
            </Popover>

            <ThemeToggle />

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  className="h-9 gap-2 px-1.5 sm:px-2"
                >
                  <Avatar className="size-7">
                    <AvatarFallback className="text-xs">
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                  <span className="hidden min-w-0 flex-col items-start text-left leading-tight lg:flex">
                    <span className="max-w-28 truncate text-xs font-medium">
                      {user.name}
                    </span>
                    <span className="max-w-28 truncate text-[10px] text-muted-foreground">
                      {roleLabel}
                    </span>
                  </span>
                  <ChevronDown className="hidden size-3.5 text-muted-foreground sm:block" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuLabel className="font-normal">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-sm font-medium">{user.name}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {user.email}
                    </span>
                    <span className="mt-1 text-xs text-muted-foreground">
                      {roleLabel}
                      {role === "staff" && user.department
                        ? ` · ${user.department}`
                        : ""}
                    </span>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  {role === "staff" ? (
                    <DropdownMenuItem asChild>
                      <Link href="/staff/profile">
                        <UserRound />
                        Profil &amp; akun
                      </Link>
                    </DropdownMenuItem>
                  ) : (
                    <DropdownMenuItem asChild>
                      <Link href={nav.home}>
                        <LayoutDashboard />
                        Dashboard
                      </Link>
                    </DropdownMenuItem>
                  )}
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  disabled={isLoggingOut}
                  onSelect={(event) => {
                    event.preventDefault();
                    handleLogout();
                  }}
                >
                  {isLoggingOut ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <LogOut />
                  )}
                  {isLoggingOut ? "Keluar…" : "Keluar"}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <div className="flex min-w-0 flex-1 flex-col gap-6 p-4 sm:p-6 lg:p-8">
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}

function AppShellSidebar({
  nav,
  workspace,
  pathname,
  cartCount,
  onOpenCart,
}: {
  nav: { label: string; home: string; items: NavItem[] };
  workspace: string;
  pathname: string;
  cartCount: number;
  onOpenCart: () => void;
}) {
  const { isMobile, setOpenMobile } = useSidebar();

  function closeMobileSidebar() {
    if (isMobile) setOpenMobile(false);
  }

  return (
    <Sidebar collapsible="icon" variant="sidebar">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild tooltip="Gudang Nimo">
              <Link href={nav.home} onClick={closeMobileSidebar}>
                <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                  <Warehouse className="size-4" />
                </div>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-semibold">Gudang Nimo</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {workspace}
                  </span>
                </div>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>{nav.label}</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {nav.items.map((item) => {
                if (item.action === "cart") {
                  return (
                    <SidebarMenuItem key={item.label}>
                      <SidebarMenuButton
                        tooltip={item.label}
                        onClick={() => {
                          closeMobileSidebar();
                          onOpenCart();
                        }}
                        className="cursor-pointer"
                      >
                        <item.icon />
                        <span>{item.label}</span>
                        {cartCount > 0 && (
                          <span className="ml-auto rounded-full bg-primary px-1.5 py-0.5 text-[10px] leading-none font-medium text-primary-foreground">
                            {cartCount}
                          </span>
                        )}
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                }
                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton
                      asChild
                      tooltip={item.label}
                      isActive={isItemActive(item, pathname)}
                    >
                      <Link href={item.href} onClick={closeMobileSidebar}>
                        <item.icon />
                        <span>{item.label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <div className="rounded-lg border border-dashed bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground group-data-[collapsible=icon]:hidden">
          <span className="font-medium text-foreground">
            Fase 6 · Hardening &amp; PWA
          </span>
          <br />
          Audit trail lengkap dengan filter, dukungan PWA/offline, header
          keamanan, serta halaman error &amp; health check terkelola.
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
