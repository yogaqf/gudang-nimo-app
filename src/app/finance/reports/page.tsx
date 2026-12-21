import type { Metadata } from "next";
import { FileBarChart } from "lucide-react";
import { PagePlaceholder } from "@/components/preview/page-placeholder";

export const metadata: Metadata = {
  title: "Laporan Finance — Gudang Nimo",
};

export default function FinanceReportsPage() {
  return (
    <PagePlaceholder
      title="Laporan Keuangan & Operasional"
      description="Lihat laporan seluruh property, termasuk nilai persediaan, nilai SR, dan utang antar-property."
      phase="Phase 5 — Dashboard & Reporting"
      icon={FileBarChart}
      features={[
        "Ringkasan nilai persediaan dan nilai SR seluruh property",
        "Laporan utang antar-property dan pengembalian",
        "Filter berdasarkan property, departemen, periode, dan status",
        "Export laporan ke Excel (XLSX) dan PDF",
      ]}
      backHref="/finance"
    />
  );
}
