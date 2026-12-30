import type { Metadata } from "next";

import { StoreRequestManager } from "@/components/store-requests/store-request-manager";
import { getFinanceStoreRequests } from "@/lib/store-requests/queries";

export const instant = false;

export const metadata: Metadata = {
  title: "Persetujuan Store Request — Gudang Nimo",
};

export default async function FinanceStoreRequestsPage() {
  const requests = await getFinanceStoreRequests();
  return <StoreRequestManager requests={requests} mode="finance" />;
}
