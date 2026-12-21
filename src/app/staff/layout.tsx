import type { ReactNode } from "react";

import { AppShell } from "@/components/app-shell";
import { CartProvider } from "@/components/staff/cart-provider";
import { requireRole } from "@/lib/auth/dal";
import { getNotificationsForUser } from "@/lib/notifications/queries";
import { getStaffCatalog } from "@/lib/products/queries";

export const instant = false;

export default async function StaffLayout({ children }: { children: ReactNode }) {
  const user = await requireRole("staff");
  const [{ products, categories }, notifications] = await Promise.all([
    getStaffCatalog(user),
    getNotificationsForUser(user.id),
  ]);
  const staff = {
    name: user.name,
    department: user.department ?? "Staff Departemen",
    departmentCode: user.departmentCode ?? "ST",
    propertyName: user.propertyName ?? "Property belum diatur",
  };

  return (
    <CartProvider staff={staff} products={products} categories={categories}>
      <AppShell role="staff" user={user} notifications={notifications}>
        {children}
      </AppShell>
    </CartProvider>
  );
}
