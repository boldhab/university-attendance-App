import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { requirePageAdmin } from "@/lib/admin/session";

export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  const { account, expiresAt } = await requirePageAdmin();
  return (
    <AppShell administrator={{ name: account.name, expiresAt }}>
      {children}
    </AppShell>
  );
}
