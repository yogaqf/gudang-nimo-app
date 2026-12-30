import type { Metadata } from "next";

import { BorrowingManager } from "@/components/borrowing/borrowing-manager";
import { getAdminBorrowingPageData } from "@/lib/borrowing/queries";

export const instant = false;

export const metadata: Metadata = {
  title: "Peminjaman Antar-Property — Gudang Nimo",
};

export default async function AdminBorrowingPage() {
  const { borrowings, properties, products } =
    await getAdminBorrowingPageData();
  return (
    <BorrowingManager
      mode="admin"
      borrowings={borrowings}
      properties={properties}
      products={products}
    />
  );
}
