import type { Metadata } from "next";
import { ArrowLeftRight } from "lucide-react";
import { PagePlaceholder } from "@/components/preview/page-placeholder";

export const metadata: Metadata = {
  title: "Peminjaman Antar-Property — Gudang Nimo",
};

export default function AdminBorrowingPage() {
  return (
    <PagePlaceholder
      title="Peminjaman Antar-Property"
      description="Catat peminjaman barang antar-property, proses pengeluaran barang setelah disetujui Finance, dan catat pengembalian dari property peminjam."
      phase="Phase 4 — Inter-Property"
      icon={ArrowLeftRight}
      features={[
        "Buat transaksi peminjaman dengan nomor unik dan rincian barang",
        "Proses pengeluaran barang setelah approval Finance — stok property pemberi berkurang",
        "Catat penerimaan pengembalian barang dari property peminjam",
        "Pantau sisa kewajiban tiap transaksi hingga lunas",
      ]}
      backHref="/admin"
    />
  );
}
