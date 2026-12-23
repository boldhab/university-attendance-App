export const roles = ["admin", "teacher", "student"] as const;
export type Role = typeof roles[number];
export const statuses = ["pending", "active", "inactive"] as const;
export type AccountStatus = typeof statuses[number];

export class RequestError extends Error {
    constructor(readonly status: number, readonly code: string) {
        super(code);
    }
}

export function accountPolicy(data: unknown, uid: string): { role: Role; status: AccountStatus } {
    const profile = data as Record<string, unknown> | undefined;
    if (!profile || profile.id !== uid ||
        !roles.includes(profile.role as Role) || !statuses.includes(profile.status as AccountStatus)) {
        throw new RequestError(403, "profile_required");
    }
    return { role: profile.role as Role, status: profile.status as AccountStatus };
}

export function requireActive(data: unknown, uid: string, allowed: readonly Role[]) {
    const profile = accountPolicy(data, uid);
    if (profile.status !== "active" || !allowed.includes(profile.role)) {
        throw new RequestError(403, "permission_denied");
    }
    return profile;
}

export function assertDemoEnvironment(env: NodeJS.ProcessEnv) {
    if (env.FUNCTIONS_EMULATOR !== "true" ||
        env.GCLOUD_PROJECT !== "demo-attendify" ||
        env.FIREBASE_AUTH_EMULATOR_HOST !== "127.0.0.1:9099" ||
        env.FIRESTORE_EMULATOR_HOST !== "127.0.0.1:8080" ||
        (env.GOOGLE_CLOUD_PROJECT && env.GOOGLE_CLOUD_PROJECT !== "demo-attendify") ||
        env.GOOGLE_APPLICATION_CREDENTIALS) {
        throw new RequestError(503, "service_unavailable");
    }
}

export type FunctionsEnvironment = {
    mode: "emulator" | "online";
    projectId: string;
};

function parseFirebaseConfigProjectId(raw: string | undefined): string | undefined {
    if (!raw) return undefined;
    try {
        const parsed = JSON.parse(raw) as { projectId?: unknown };
        return typeof parsed.projectId === "string" ? parsed.projectId : undefined;
    } catch {
        return undefined;
    }
}

export function resolveFunctionsEnvironment(env: NodeJS.ProcessEnv): FunctionsEnvironment {
    if (env.FUNCTIONS_EMULATOR === "true") {
        assertDemoEnvironment(env);
        return { mode: "emulator", projectId: "demo-attendify" };
    }
    if (env.FIREBASE_AUTH_EMULATOR_HOST || env.FIRESTORE_EMULATOR_HOST) {
        throw new RequestError(503, "service_unavailable");
    }
    const projectId = env.GCLOUD_PROJECT || env.GOOGLE_CLOUD_PROJECT || parseFirebaseConfigProjectId(env.FIREBASE_CONFIG);
    if (!projectId || projectId === "demo-attendify") {
        throw new RequestError(503, "service_unavailable");
    }
    return { mode: "online", projectId };
}

export function objectInput(input: unknown, fields: readonly string[]): Record<string, unknown> {
    if (!input || typeof input !== "object" || Array.isArray(input) ||
        Object.keys(input).length !== fields.length ||
        !fields.every(field => Object.hasOwn(input, field))) {
        throw new RequestError(400, "invalid_input");
    }
    return input as Record<string, unknown>;
}

const identifier = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;

export function documentId(input: unknown): string {
    if (typeof input !== "string" || !identifier.test(input)) {
        throw new RequestError(400, "invalid_input");
    }
    return input;
}

export function registrationInput(input: unknown) {
    const data = objectInput(input, ["name", "studentId", "departmentId", "year", "semester"]);
    const name = typeof data.name === "string" ? data.name.trim() : "";
    const studentId = typeof data.studentId === "string" ? data.studentId.trim() : "";
    if (!name || name.length > 120 || /\p{C}/u.test(name) ||
        !/^[A-Za-z0-9][A-Za-z0-9_./-]{0,59}$/.test(studentId) ||
        typeof data.year !== "string" || !/^[1-9]\d?$/.test(data.year) ||
        typeof data.semester !== "string" || !/^[1-9]\d?$/.test(data.semester)) {
        throw new RequestError(400, "invalid_input");
    }
    return { name, studentId, departmentId: documentId(data.departmentId), year: data.year, semester: data.semester };
}
