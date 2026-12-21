import type { Metadata } from "next";
import { ArrowLeftRight } from "lucide-react";
import { PagePlaceholder } from "@/components/preview/page-placeholder";

export const metadata: Metadata = {
  title: "Peminjaman — Gudang Nimo",
};

export default function FinanceBorrowingPage() {
  return (
    <PagePlaceholder
      title="Peminjaman & Pengembalian"
      description="Setujui peminjaman antar-property, verifikasi pengembalian barang, dan pantau laporan utang antar-property."
      phase="Phase 4 — Inter-Property"
      icon={ArrowLeftRight}
      features={[
        "Meninjau dan menyetujui atau menolak peminjaman antar-property",
        "Memverifikasi pengembalian barang dari property peminjam",
        "Melihat sisa kewajiban tiap transaksi dan laporan utang antar-property",
        "Transparansi riwayat peminjaman untuk seluruh property",
      ]}
      backHref="/finance"
    />
  );
}
