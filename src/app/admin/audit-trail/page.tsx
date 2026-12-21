import type { Metadata } from "next";
import { ScrollText } from "lucide-react";
import { PagePlaceholder } from "@/components/preview/page-placeholder";

export const metadata: Metadata = {
  title: "Audit Trail — Gudang Nimo",
};

export default function AdminAuditTrailPage() {
  return (
    <PagePlaceholder
      title="Audit Trail"
      description="Jejak audit seluruh aktivitas penting: siapa yang melakukan tindakan, data sebelum dan sesudah, waktu, referensi transaksi, dan property terkait."
      phase="Phase 6 — Hardening & Deployment"
      icon={ScrollText}
      features={[
        "Mencatat login penting dan perubahan akun",
        "Mencatat pembuatan SR, approval, rejection, dan pembatalan",
        "Mencatat Stock In, Stock Out, Stock Adjustment, dan perubahan produk",
        "Mencatat peminjaman, persetujuan, pengembalian, dan verifikasinya",
      ]}
      backHref="/admin"
    />
  );
}
