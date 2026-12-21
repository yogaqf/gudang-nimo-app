import type { Metadata } from "next";

import { ProductManager } from "@/components/admin/product-manager";
import { requireRoles } from "@/lib/auth/dal";
import {
  getManagedCategories,
  getManagedProducts,
  getProductPropertyOptions,
  getProductPurchaseHistory,
} from "@/lib/products/queries";

export const instant = false;

export const metadata: Metadata = {
  title: "Katalog Produk — Gudang Nimo",
};

export default async function FinanceProductsPage() {
  await requireRoles(["admin", "finance"]);
  const [products, categories, properties, purchaseHistoryByProduct] =
    await Promise.all([
      getManagedProducts(),
      getManagedCategories(),
      getProductPropertyOptions(),
      getProductPurchaseHistory(),
    ]);

  return (
    <div className="flex flex-col gap-6">
      <div className="space-y-1.5">
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Produk &amp; Katalog
        </p>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          Katalog Produk
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
          Kelola produk per property: tambah atau ubah produk, unggah foto,
          atur kategori, harga perolehan (AVG), minimum stok, serta nonaktifkan
          produk tanpa menghapus riwayat transaksi.
        </p>
      </div>

      <ProductManager
        products={products}
        categories={categories}
        properties={properties}
        purchaseHistoryByProduct={purchaseHistoryByProduct}
      />
    </div>
  );
}
