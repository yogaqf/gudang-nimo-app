import type { Metadata } from "next";

import { ReportsManager } from "@/components/reports/reports-manager";
import { getReportsPageData } from "@/lib/reports/queries";

export const instant = false;

export const metadata: Metadata = {
  title: "Laporan & Export — Gudang Nimo",
};

export default async function AdminReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const data = await getReportsPageData(params);
  return <ReportsManager data={data} mode="admin" />;
}
