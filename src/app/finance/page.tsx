import type { Metadata } from "next";

import { FinanceDashboard } from "@/components/finance/finance-dashboard";
import { getFinanceBorrowings } from "@/lib/borrowing/queries";
import { getFinancePropertySummaries } from "@/lib/inventory/queries";
import { getFinanceStoreRequests } from "@/lib/store-requests/queries";

export const instant = false;

export const metadata: Metadata = {
  title: "Dashboard Finance — Gudang Nimo",
};

export default async function FinancePage() {
  const [requests, propertySummaries, borrowings] = await Promise.all([
    getFinanceStoreRequests(),
    getFinancePropertySummaries(),
    getFinanceBorrowings(),
  ]);

  return (
    <FinanceDashboard
      requests={requests}
      propertySummaries={propertySummaries}
      borrowings={borrowings}
    />
  );
}
