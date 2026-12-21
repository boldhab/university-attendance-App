import { SettingsPanel } from "@/features/settings/settings-panel";
import { requirePageAdmin } from "@/lib/admin/session";
import { readSettings } from "@/lib/admin/settings";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const admin = await requirePageAdmin();
  const institution = await readSettings(admin);
  return (
    <SettingsPanel
      name={admin.account.name}
      email={admin.email}
      institution={institution}
    />
  );
}
