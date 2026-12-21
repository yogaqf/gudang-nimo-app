import type { Metadata } from "next";

import { FinanceDashboard } from "@/components/finance/finance-dashboard";
import { getFinancePropertySummaries } from "@/lib/inventory/queries";
import { getFinanceStoreRequests } from "@/lib/store-requests/queries";

export const metadata: Metadata = {
  title: "Dashboard Finance — Gudang Nimo",
};

export default async function FinancePage() {
  const [requests, propertySummaries] = await Promise.all([
    getFinanceStoreRequests(),
    getFinancePropertySummaries(),
  ]);

  return (
    <FinanceDashboard
      requests={requests}
      propertySummaries={propertySummaries}
    />
  );
}
