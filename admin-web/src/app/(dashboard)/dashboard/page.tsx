import { Dashboard } from "@/features/dashboard/dashboard";
import { requirePageAdmin } from "@/lib/admin/session";
import { dashboardFilters, readDashboard } from "@/lib/admin/dashboard";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await requirePageAdmin();
  const filters = dashboardFilters(await searchParams);
  return (
    <Dashboard data={await readDashboard(admin, filters)} filters={filters} />
  );
}
