import type { Metadata } from "next";
import { FileBarChart } from "lucide-react";
import { PagePlaceholder } from "@/components/preview/page-placeholder";

export const metadata: Metadata = {
  title: "Laporan — Gudang Nimo",
};

export default function AdminReportsPage() {
  return (
    <PagePlaceholder
      title="Laporan & Export"
      description="Sepuluh jenis laporan operasional dan keuangan seluruh property, dapat difilter dan diekspor ke Excel (XLSX) serta PDF."
      phase="Phase 5 — Dashboard & Reporting"
      icon={FileBarChart}
      features={[
        "Riwayat SR per departemen dan total nilai SR",
        "Produk paling banyak diminta serta ringkasan pemakaian bulanan",
        "Laporan Stock In, Stock Out, Stock Adjustment, dan stok tersedia",
        "Laporan peminjaman, pengembalian, sisa kewajiban + export XLSX/PDF",
      ]}
      backHref="/admin"
    />
  );
}
