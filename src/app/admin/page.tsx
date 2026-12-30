import type { Metadata } from "next";

import { AdminDashboard } from "@/components/admin/admin-dashboard";
import { getAdminBorrowings } from "@/lib/borrowing/queries";
import { getAdminInventoryOverview } from "@/lib/inventory/queries";
import { getAdminStoreRequests } from "@/lib/store-requests/queries";

export const instant = false;

export const metadata: Metadata = {
  title: "Dashboard Operasional — Gudang Nimo",
};

export default async function AdminPage() {
  const [inventory, requests, borrowings] = await Promise.all([
    getAdminInventoryOverview(),
    getAdminStoreRequests(),
    getAdminBorrowings(),
  ]);

  return (
    <AdminDashboard
      inventory={inventory}
      requests={requests}
      borrowings={borrowings}
    />
  );
}
