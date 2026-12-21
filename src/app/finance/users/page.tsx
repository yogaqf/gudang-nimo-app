import type { Metadata } from "next";

import { UserManager } from "@/components/admin/user-manager";
import { requireRoles } from "@/lib/auth/dal";
import { getManagedUsers, getPropertyOptions } from "@/lib/users/queries";

export const instant = false;

export const metadata: Metadata = {
  title: "Manajemen Pengguna — Gudang Nimo",
};

export default async function FinanceUsersPage() {
  const currentUser = await requireRoles(["admin", "finance"]);
  const [users, properties] = await Promise.all([
    getManagedUsers(),
    getPropertyOptions(),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div className="space-y-1.5">
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Administrasi
        </p>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          Manajemen Pengguna
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
          Kelola akun pengguna, role, property, dan status aktif. Setiap
          perubahan tercatat di audit trail dan berlaku langsung di server.
        </p>
      </div>

      <UserManager
        users={users}
        properties={properties}
        currentUserId={currentUser.id}
      />
    </div>
  );
}
