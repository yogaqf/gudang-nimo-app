import type { Metadata } from "next";
import { Catalog } from "@/components/staff/catalog";

export const metadata: Metadata = {
  title: "Katalog Produk — Gudang Nimo",
  description:
    "Pilih kebutuhan departemen dari katalog produk property-mu dan ajukan Store Request.",
};

export default function StaffCatalogPage() {
  return <Catalog />;
}
