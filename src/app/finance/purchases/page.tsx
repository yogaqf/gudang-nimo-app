import type { Metadata } from "next";

import { PurchaseManager } from "@/components/admin/purchase-manager";
import { getPurchasesPageData } from "@/lib/purchases/queries";

export const metadata: Metadata = {
  title: "Pembelian (Stock In) — Gudang Nimo",
};

export default async function FinancePurchasesPage() {
  const { purchases, products, properties, suppliers } =
    await getPurchasesPageData();
  return (
    <PurchaseManager
      purchases={purchases}
      products={products}
      properties={properties}
      suppliers={suppliers}
    />
  );
}
