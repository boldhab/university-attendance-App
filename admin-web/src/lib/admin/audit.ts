import { FieldValue, type Transaction } from "@/lib/firebase/admin";
import type { requireAdmin } from "./session";

type Admin = Awaited<ReturnType<typeof requireAdmin>>;

export interface AdminAuditInput {
  action: string;
  targetType: string;
  targetId: string;
  summary: Record<string, unknown>;
  requestId?: string | null;
}

/**
 * Writes an immutable audit_logs entry inside an existing adminTransaction.
 * Never include credentials, tokens, or unnecessary personal data in `summary`.
 */
export function writeAdminAuditLogInTransaction(
  tx: Transaction,
  admin: Admin,
  input: AdminAuditInput
): string {
  const ref = admin.db.collection("audit_logs").doc();
  tx.set(ref, {
    auditId: ref.id,
    actorUid: admin.account.uid,
    actorRole: "ADMIN",
    action: input.action,
    targetType: input.targetType,
    targetId: input.targetId,
    summary: input.summary,
    requestId: input.requestId ?? null,
    timestamp: FieldValue.serverTimestamp(),
  });
  return ref.id;
}
