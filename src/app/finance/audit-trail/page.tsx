import type { Metadata } from "next";
import { ScrollText } from "lucide-react";
import { PagePlaceholder } from "@/components/preview/page-placeholder";

export const metadata: Metadata = {
  title: "Audit Trail Finance — Gudang Nimo",
};

export default function FinanceAuditTrailPage() {
  return (
    <PagePlaceholder
      title="Audit Trail"
      description="Akses jejak audit aktivitas penting seluruh property untuk kebutuhan kontrol Finance."
      phase="Phase 6 — Hardening & Deployment"
      icon={ScrollText}
      features={[
        "Riwayat approval, rejection, dan pembatalan SR",
        "Riwayat persetujuan peminjaman dan verifikasi pengembalian",
        "Perubahan produk dan data penting lainnya",
        "Filter berdasarkan user, property, jenis tindakan, dan periode",
      ]}
      backHref="/finance"
    />
  );
}
