import { FieldValue, Firestore, Transaction } from "firebase-admin/firestore";

export type AuditActorRole = "STUDENT" | "TEACHER" | "ADMIN" | "SYSTEM";

export interface AuditLogInput {
    actorUid: string;
    actorRole: AuditActorRole;
    action: string;
    targetType: string;
    targetId: string;
    summary: Record<string, unknown>;
    requestId?: string | null;
}

/**
 * Writes an immutable audit log entry with a trusted server timestamp.
 * Never include credentials, tokens, or unnecessary personal data in `summary`.
 */
export function buildAuditLogDoc(input: AuditLogInput) {
    return {
        actorUid: input.actorUid,
        actorRole: input.actorRole,
        action: input.action,
        targetType: input.targetType,
        targetId: input.targetId,
        summary: input.summary,
        requestId: input.requestId ?? null,
        timestamp: FieldValue.serverTimestamp(),
    };
}

export async function writeAuditLog(db: Firestore, input: AuditLogInput): Promise<string> {
    const ref = db.collection("audit_logs").doc();
    await ref.set({
        auditId: ref.id,
        ...buildAuditLogDoc(input),
    });
    return ref.id;
}

export function writeAuditLogInTransaction(
    tx: Transaction,
    db: Firestore,
    input: AuditLogInput
): string {
    const ref = db.collection("audit_logs").doc();
    tx.set(ref, {
        auditId: ref.id,
        ...buildAuditLogDoc(input),
    });
    return ref.id;
}
