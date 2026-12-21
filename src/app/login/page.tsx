import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { LoginForm } from "@/components/auth/login-form";
import { ROLE_HOME } from "@/lib/auth/roles";
import { getCurrentUser } from "@/lib/auth/session";

export const instant = false;

export const metadata: Metadata = {
  title: "Masuk — Gudang Nimo",
  description:
    "Masuk ke Gudang Nimo, sistem warehouse & Store Request multi-property.",
};

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect(ROLE_HOME[user.role]);
  return <LoginForm />;
}
