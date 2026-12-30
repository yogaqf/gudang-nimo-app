import type { Metadata } from "next";

import { BorrowingManager } from "@/components/borrowing/borrowing-manager";
import { getFinanceBorrowingPageData } from "@/lib/borrowing/queries";

export const instant = false;

export const metadata: Metadata = {
  title: "Peminjaman — Gudang Nimo",
};

export default async function FinanceBorrowingPage() {
  const { borrowings } = await getFinanceBorrowingPageData();
  return <BorrowingManager mode="finance" borrowings={borrowings} />;
}
