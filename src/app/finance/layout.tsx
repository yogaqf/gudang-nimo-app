import type { ReactNode } from "react";

import { AppShell } from "@/components/app-shell";
import { requireRole } from "@/lib/auth/dal";
import { getNotificationsForUser } from "@/lib/notifications/queries";

export const instant = false;

export default async function FinanceLayout({ children }: { children: ReactNode }) {
  const user = await requireRole("finance");
  const notifications = await getNotificationsForUser(user.id);
  return (
    <AppShell role="finance" user={user} notifications={notifications}>
      {children}
    </AppShell>
  );
}
