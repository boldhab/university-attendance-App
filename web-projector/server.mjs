import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const authCookie = "attendify_projection";
const cookieOptions = "HttpOnly; SameSite=Strict; Path=/api/projection";
const grantPattern =
  /^PROJECTION1\.[A-Za-z0-9][A-Za-z0-9_-]{0,127}\.[A-Za-z0-9_-]{32}$/;
const pairingPattern =
  /^ATTENDIFY-PROJECT1\.[A-Za-z0-9][A-Za-z0-9_-]{0,127}\.[A-Za-z0-9_-]{32}$/;
const headers = {
  "Content-Security-Policy":
    "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; font-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Permissions-Policy":
    "camera=(), microphone=(), geolocation=(), payment=(), fullscreen=(self)",
  "Cache-Control": "no-store",
};
const assets = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/projector.css", ["projector.css", "text/css; charset=utf-8"]],
  ["/projector.js", ["projector.js", "text/javascript; charset=utf-8"]],
  [
    "/projector-state.js",
    ["projector-state.js", "text/javascript; charset=utf-8"],
  ],
  ["/qrcode.mjs", ["qrcode.mjs", "text/javascript; charset=utf-8"]],
]);
function resolveProjectorUpstream(env = process.env) {
  if (env.ATTENDIFY_DATA_MODE === "online") {
    if (!env.ATTENDIFY_PROJECTOR_UPSTREAM) {
      throw new Error("Online projector requires an explicit ATTENDIFY_PROJECTOR_UPSTREAM.");
    }
    const parsed = new URL(env.ATTENDIFY_PROJECTOR_UPSTREAM);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new Error("ATTENDIFY_PROJECTOR_UPSTREAM must use http or https.");
    }
    return parsed.href.endsWith("/") ? parsed.href : `${parsed.href}/`;
  }
  return "http://127.0.0.1:5001/demo-attendify/us-central1/";
}

const upstream = resolveProjectorUpstream();
const backendErrors = new Set([
  "projection_invalid",
  "projection_revoked",
  "projection_expired",
  "session_closed",
  "session_expired",
  "session_not_found",
  "session_unavailable",
  "session_academic_scope_unavailable",
  "attendance_credential_unavailable",
  "permission_denied",
  "account_inactive",
  "account_pending",
]);

function json(response, status, value) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
  });
  response.end(JSON.stringify(value));
}

function clearGrant(response) {
  response.setHeader(
    "Set-Cookie",
    `${authCookie}=; ${cookieOptions}; Max-Age=0`,
  );
}

async function pairingCode(request) {
  if (request.headers["content-type"] !== "application/json") return null;
  const chunks = [];
  let bytes = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    bytes += chunk.length;
    if (bytes > 512) {
      request.resume();
      // Keep the socket open long enough to send the 400 response.
      return null;
    }
    chunks.push(chunk);
  }
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString());
    return typeof body?.code === "string" &&
      Object.keys(body).length === 1 &&
      pairingPattern.test(body.code)
      ? body.code
      : null;
  } catch {
    return null;
  }
}

async function project(request, response, pair) {
  const authorization = pair
    ? await pairingCode(request)
    : request.headers.cookie
        ?.split(/; */)
        .find((part) => part.startsWith(`${authCookie}=`))
        ?.slice(authCookie.length + 1);
  if (pair && !authorization)
    return json(response, 400, { error: "projection_invalid" });
  if (!pair && (!authorization || !grantPattern.test(authorization))) {
    clearGrant(response);
    return json(response, 401, { error: "projection_missing" });
  }
  let result;
  let data;
  try {
    const operation = pair
      ? "exchangeAttendanceProjection"
      : "readAttendanceProjection";
    result = await fetch(upstream + operation, {
      method: "POST",
      redirect: "error",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ authorization }),
      signal: AbortSignal.timeout(4_500),
    });
    data = await result.json();
  } catch {
    return json(response, 503, { error: "connection_unavailable" });
  }
  if (!result.ok) {
    if (result.status >= 500)
      return json(response, 502, { error: "service_unavailable" });
    if (!pair) clearGrant(response);
    return json(response, result.status, {
      error: backendErrors.has(data?.error)
        ? data.error
        : "session_unavailable",
    });
  }
  if (pair) {
    if (
      !data ||
      typeof data.authorization !== "string" ||
      !grantPattern.test(data.authorization) ||
      !Number.isInteger(data.expiresInSeconds) ||
      data.expiresInSeconds < 1 ||
      data.expiresInSeconds > 3600
    ) {
      return json(response, 409, { error: "projection_expired" });
    }
    response.setHeader(
      "Set-Cookie",
      `${authCookie}=${data.authorization}; ${cookieOptions}; Max-Age=${data.expiresInSeconds}`,
    );
    return json(response, 200, { paired: true });
  }
  if (!data || typeof data !== "object")
    return json(response, 502, { error: "service_unavailable" });
  const {
    qrPayload,
    generation,
    credentialExpiresAt,
    sessionExpiresAt,
    sessionStartedAt,
    serverTime,
    nextRefreshAt,
    projectionExpiresAt,
    courseName,
    courseCode,
    sectionName,
  } = data;
  return json(response, 200, {
    qrPayload,
    generation,
    credentialExpiresAt,
    sessionExpiresAt,
    sessionStartedAt,
    serverTime,
    nextRefreshAt,
    projectionExpiresAt,
    courseName,
    courseCode,
    sectionName,
  });
}

export function createProjectorServer(origin) {
  const host = new URL(origin).host;
  const server = createServer(async (request, response) => {
    for (const [name, value] of Object.entries(headers))
      response.setHeader(name, value);
    if (request.headers.host !== host)
      return json(response, 403, { error: "origin_denied" });
    const route = request.url;
    if (request.method === "GET" && route?.startsWith("/?")) {
      response.writeHead(303, { Location: "/" });
      return response.end();
    }
    if (
      route === "/api/projection/pair" ||
      route === "/api/projection/current"
    ) {
      if (request.method !== "POST") {
        response.setHeader("Allow", "POST");
        return json(response, 405, { error: "invalid_request" });
      }
      if (
        request.headers.origin !== origin ||
        (request.headers["sec-fetch-site"] &&
          request.headers["sec-fetch-site"] !== "same-origin")
      ) {
        return json(response, 403, { error: "origin_denied" });
      }
      try {
        return await project(request, response, route.endsWith("/pair"));
      } catch {
        return json(response, 503, { error: "connection_unavailable" });
      }
    }
    const asset = assets.get(route);
    if (!asset || !["GET", "HEAD"].includes(request.method)) {
      return json(response, 404, { error: "not_found" });
    }
    try {
      const content = await readFile(
        new URL(`dist/${asset[0]}`, import.meta.url),
      );
      response.writeHead(200, { "Content-Type": asset[1] });
      response.end(request.method === "HEAD" ? undefined : content);
    } catch {
      json(response, 503, { error: "service_unavailable" });
    }
  });
  server.requestTimeout = 10_000;
  server.headersTimeout = 7_000;
  return server;
}

function resolveProjectorStartupConfig(env = process.env) {
  if (env.ATTENDIFY_DATA_MODE !== "online" && env.ATTENDIFY_ENV !== "emulator") {
    throw new Error(
      "Set ATTENDIFY_ENV=emulator or ATTENDIFY_DATA_MODE=online to start the local projector.",
    );
  }
  const port = Number(env.ATTENDIFY_PROJECTOR_PORT ?? "3210");
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    throw new Error("Invalid local projector port.");
  }
  const upstreamUrl = resolveProjectorUpstream(env);
  const host = "127.0.0.1";
  const origin = `http://${host}:${port}`;
  return { host, port, origin, upstream: upstreamUrl };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { host, port, origin } = resolveProjectorStartupConfig(process.env);
  createProjectorServer(origin).listen(port, host, () =>
    process.stdout.write(`Attendify projector listening on ${origin}\n`),
  );
}

export { resolveProjectorStartupConfig, resolveProjectorUpstream };
