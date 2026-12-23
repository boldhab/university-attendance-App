import "server-only";

import { z } from "zod";
import { getAdminFirebaseApp, getAdminAuth } from "@/lib/firebase/admin";
import { serverFirebaseAuthConfig } from "@/lib/firebase/environment";
import { AdminFailure, invalidCredentials } from "./failure";

async function passwordRequest(
  operation: "signInWithPassword" | "sendOobCode" | "update",
  body: object,
) {
  getAdminFirebaseApp();
  const { endpoint, apiKey, projectId } = serverFirebaseAuthConfig(process.env);
  const response = await fetch(
    `${endpoint}:${operation}?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(7_000),
    },
  );
  return { response, data: (await response.json()) as unknown, projectId };
}

const authError = z.object({ error: z.object({ message: z.string() }) });
const credentials = z.object({ idToken: z.string().min(1) });
const rejectedCredentials = new Set([
  "EMAIL_NOT_FOUND",
  "INVALID_PASSWORD",
  "INVALID_LOGIN_CREDENTIALS",
  "USER_DISABLED",
  "INVALID_EMAIL",
]);

export async function verifyPassword(email: string, password: string) {
  const { response, data, projectId } = await passwordRequest(
    "signInWithPassword",
    {
      email,
      password,
      returnSecureToken: true,
    },
  );
  if (!response.ok) {
    const error = authError.safeParse(data);
    if (error.success && rejectedCredentials.has(error.data.error.message))
      invalidCredentials();
    if (response.status === 429)
      throw new AdminFailure(429, "throttled", "Try again later.");
    throw new AdminFailure(
      503,
      "auth_unavailable",
      "Sign-in is temporarily unavailable.",
    );
  }
  const parsed = credentials.safeParse(data);
  if (!parsed.success)
    throw new Error("Firebase Auth returned an invalid response.");
  const { idToken } = parsed.data;
  const claims = await getAdminAuth().verifyIdToken(idToken, true);
  if (
    claims.aud !== projectId ||
    claims.firebase.sign_in_provider !== "password" ||
    !claims.uid ||
    claims.uid.includes("/") ||
    claims.uid === "." ||
    claims.uid === ".."
  ) {
    invalidCredentials();
  }
  return { claims, idToken };
}

export async function requestRecovery(email: string) {
  const { response, data } = await passwordRequest("sendOobCode", {
    requestType: "PASSWORD_RESET",
    email,
  });
  const error = authError.safeParse(data);
  if (
    response.ok ||
    (error.success && rejectedCredentials.has(error.data.error.message))
  )
    return;
  if (
    response.status === 429 ||
    (error.success && error.data.error.message.startsWith("TOO_MANY_ATTEMPTS"))
  )
    return;
  throw new AdminFailure(
    503,
    "recovery_unavailable",
    "Password recovery is temporarily unavailable.",
  );
}

export async function updatePassword(idToken: string, password: string) {
  const { response } = await passwordRequest("update", {
    idToken,
    password,
    returnSecureToken: false,
  });
  if (!response.ok)
    throw new AdminFailure(
      409,
      "password_update_failed",
      "The password change could not be confirmed. Sign in again before retrying.",
    );
}
