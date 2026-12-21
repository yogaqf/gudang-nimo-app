import type { Role } from "@/lib/types";

export const ROLE_HOME: Record<Role, string> = {
  admin: "/admin",
  finance: "/finance",
  staff: "/staff",
};

export const ROLE_LABEL: Record<Role, string> = {
  admin: "Admin / Storekeeper",
  finance: "Finance",
  staff: "Staff Departemen",
};

export const ROLE_OPTIONS: Array<{ value: Role; label: string; description: string }> = [
  {
    value: "staff",
    label: "Staff Departemen",
    description: "Satu property, membuat Store Request.",
  },
  {
    value: "finance",
    label: "Finance",
    description: "Akses semua property, menyetujui SR & peminjaman.",
  },
  {
    value: "admin",
    label: "Admin / Storekeeper",
    description: "Akses semua property, kelola gudang & pengguna.",
  },
];

export function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
