import "server-only";

import { AdminFailure } from "./failure";

export function verifyOrigin(request: Request) {
  const configured =
    process.env.ATTENDIFY_APP_ORIGIN ?? "http://127.0.0.1:3000";
  const expected = new URL(configured);
  if (
    !["localhost", "127.0.0.1"].includes(expected.hostname) ||
    !["http:", "https:"].includes(expected.protocol) ||
    configured !== expected.origin
  ) {
    throw new AdminFailure(
      503,
      "origin_unavailable",
      "The administrator origin is unavailable.",
    );
  }
  if (
    request.headers.get("origin") !== expected.origin ||
    request.headers.get("host") !== expected.host
  ) {
    throw new AdminFailure(
      403,
      "invalid_origin",
      "The request origin is not allowed.",
    );
  }
  return expected;
}

export async function readJson(request: Request) {
  if (
    request.headers.get("content-type")?.split(";")[0]?.trim() !==
      "application/json" ||
    !request.body
  ) {
    throw new AdminFailure(415, "invalid_content", "Submit a JSON request.");
  }
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0;
  let json = "";
  try {
    while (true) {
      const piece = await reader.read();
      if (piece.done) break;
      size += piece.value.byteLength;
      if (size > 8192) {
        await reader.cancel();
        throw new AdminFailure(413, "too_large", "The request is too large.");
      }
      json += decoder.decode(piece.value, { stream: true });
    }
    return JSON.parse(json + decoder.decode()) as unknown;
  } catch (error) {
    if (error instanceof AdminFailure) throw error;
    throw new AdminFailure(400, "invalid_json", "Submit a valid JSON request.");
  } finally {
    reader.releaseLock();
  }
}
