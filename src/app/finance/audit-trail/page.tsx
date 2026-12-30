import type { Metadata } from "next";

import { AuditTrailManager } from "@/components/audit/audit-trail-manager";
import { getAuditTrailPageData } from "@/lib/audit/queries";

export const instant = false;

export const metadata: Metadata = {
  title: "Audit Trail Finance — Gudang Nimo",
};

export default async function FinanceAuditTrailPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const data = await getAuditTrailPageData(params);

  return (
    <div className="flex flex-col gap-6">
      <div className="space-y-1.5">
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Finance · Keamanan &amp; Kontrol
        </p>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          Audit Trail
        </h1>
        <p className="text-sm text-muted-foreground">
          Akses jejak audit aktivitas penting seluruh property untuk kebutuhan
          kontrol Finance.
        </p>
      </div>
      <AuditTrailManager data={data} mode="finance" />
    </div>
  );
}
