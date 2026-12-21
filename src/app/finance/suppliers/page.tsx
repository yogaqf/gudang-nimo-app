import type { Metadata } from "next";

import { SupplierManager } from "@/components/admin/supplier-manager";
import { getManagedSuppliers } from "@/lib/suppliers/queries";

export const metadata: Metadata = {
  title: "Daftar Supplier — Gudang Nimo",
};

export default async function FinanceSuppliersPage() {
  const suppliers = await getManagedSuppliers();
  return <SupplierManager suppliers={suppliers} />;
}
