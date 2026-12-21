import type { Metadata } from "next";

import { AdminDashboard } from "@/components/admin/admin-dashboard";
import { getAdminInventoryOverview } from "@/lib/inventory/queries";
import { getAdminStoreRequests } from "@/lib/store-requests/queries";

export const metadata: Metadata = {
  title: "Dashboard Operasional — Gudang Nimo",
};

export default async function AdminPage() {
  const [inventory, requests] = await Promise.all([
    getAdminInventoryOverview(),
    getAdminStoreRequests(),
  ]);

  return <AdminDashboard inventory={inventory} requests={requests} />;
}
