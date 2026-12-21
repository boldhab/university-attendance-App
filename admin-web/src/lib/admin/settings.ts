import "server-only";

import { FieldValue } from "@/lib/firebase/admin";
import { adminTransaction, type requireAdmin } from "./session";
import { settingsSchema, type InstitutionSettings } from "./validation";

type Admin = Awaited<ReturnType<typeof requireAdmin>>;

export async function readSettings(admin: Admin) {
  const document = await admin.db.doc("institution_settings/default").get();
  if (!document.exists) return null;
  const [name, contactEmail, timezone] = [
    "name",
    "contactEmail",
    "timezone",
  ].map((key) => document.get(key));
  const settings = settingsSchema.safeParse({ name, contactEmail, timezone });
  if (!settings.success)
    throw new Error("Stored institution settings are invalid.");
  return settings.data;
}

export function saveSettings(admin: Admin, settings: InstitutionSettings) {
  return adminTransaction(admin, (tx) => {
    tx.set(
      admin.db.doc("institution_settings/default"),
      {
        ...settings,
        updatedByUid: admin.account.uid,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
  });
}

export function saveProfile(admin: Admin, name: string) {
  return adminTransaction(admin, (tx) => {
    tx.update(admin.db.doc(`users/${admin.account.uid}`), { name });
  });
}
