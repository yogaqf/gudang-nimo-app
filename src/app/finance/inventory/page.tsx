import type { Metadata } from "next";

import { InventoryManager } from "@/components/admin/inventory-manager";
import { requireRoles } from "@/lib/auth/dal";
import { getInventoryPageData } from "@/lib/inventory/queries";

export const instant = false;

export const metadata: Metadata = {
  title: "Persediaan — Gudang Nimo",
};

export default async function FinanceInventoryPage({
  searchParams,
}: {
  searchParams: Promise<{ restock?: string | string[] }>;
}) {
  await requireRoles(["admin", "finance"]);
  const [params, inventory] = await Promise.all([
    searchParams,
    getInventoryPageData(),
  ]);

  const restockParam =
    typeof params.restock === "string" ? params.restock : null;
  const initialRestockProductId =
    restockParam &&
    inventory.products.some((product) => product.id === restockParam)
      ? restockParam
      : null;

  return (
    <div className="flex flex-col gap-6">
      <div className="space-y-1.5">
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Persediaan &amp; Mutasi Stok
        </p>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          Persediaan Gudang
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
          Catat Stock In, Stock Out, dan penyesuaian stok fisik. Setiap
          perubahan tersimpan permanen di riwayat Stock Movement beserta stok
          sebelum dan sesudahnya.
        </p>
      </div>

      <InventoryManager
        summary={inventory.summary}
        products={inventory.products}
        movements={inventory.movements}
        propertySummaries={inventory.propertySummaries}
        initialRestockProductId={initialRestockProductId}
      />
    </div>
  );
}
