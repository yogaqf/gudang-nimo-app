import type { Metadata } from "next";

import { StoreRequestManager } from "@/components/store-requests/store-request-manager";
import { getAdminStoreRequests } from "@/lib/store-requests/queries";

export const instant = false;

export const metadata: Metadata = {
  title: "Store Request — Gudang Nimo",
};

export default async function AdminStoreRequestsPage() {
  const requests = await getAdminStoreRequests();
  return <StoreRequestManager requests={requests} mode="admin" />;
}
