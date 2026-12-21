"use client";

export class ActionError extends Error {}

export async function submitAdmin(operation: string, data: object = {}) {
  const response = await fetch(`/api/admin/${operation}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify(data),
  }).catch(() => {
    throw new ActionError(
      "Could not reach Attendify. Check your connection and try again.",
    );
  });
  const result = (await response.json().catch(() => ({}))) as {
    error?: string;
    message?: string;
  };
  if (!response.ok) {
    if (
      !["login", "recover", "logout"].includes(operation) &&
      ["session_required", "administrator_required"].includes(
        result.error ?? "",
      )
    ) {
      window.location.replace(
        `/login?reason=${result.error === "session_required" ? "expired" : "denied"}`,
      );
    }
    throw new ActionError(
      result.message ?? "The request could not be completed. Try again.",
    );
  }
}
