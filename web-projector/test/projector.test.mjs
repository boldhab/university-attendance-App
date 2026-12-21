import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { once } from "node:events";
import { request } from "node:http";
import { readFile } from "node:fs/promises";
import {
  countdown,
  projectionSnapshot,
  projectionValidity,
} from "../projector-state.js";
import { createProjectorServer } from "../server.mjs";

const time = 1_800_000_000_000;
const packet = {
  qrPayload: `ATTENDIFY2.demo.1.${"a".repeat(32)}`,
  generation: 1,
  serverTime: time,
  sessionStartedAt: time - 30_000,
  sessionExpiresAt: time + 60_000,
  credentialExpiresAt: time + 45_000,
  projectionExpiresAt: time + 60_000,
  nextRefreshAt: time + 5_000,
};

describe("monotonic projection deadlines", () => {
  test("includes transport time and keeps the session timer independent of rotation", () => {
    const first = projectionSnapshot(packet, 500, 2_500);
    const renewed = projectionSnapshot(
      {
        ...packet,
        generation: 2,
        qrPayload: packet.qrPayload.replace(".1.", ".2."),
        serverTime: time + 5_000,
        credentialExpiresAt: time + 50_000,
        nextRefreshAt: time + 10_000,
      },
      5_500,
      6_500,
    );
    assert.equal(first.sessionDeadline, renewed.sessionDeadline);
    assert.equal(countdown(first.sessionDeadline, 2_500), "0:58");
    assert.equal(countdown(first.credentialDeadline, 2_500), "0:43");
    assert.equal(projectionValidity(first, 10_500), "connection_unavailable");
    assert.equal(projectionValidity(first, 45_500), "credential_expired");
    assert.equal(projectionValidity(first, 60_500), "session_expired");
  });

  test("rejects malformed data or inconsistent timestamps and inspects separate expiration", () => {
    for (const patch of [
      { generation: 3 },
      { qrPayload: "https://example.test" },
      { credentialExpiresAt: time + 60_000 },
      { nextRefreshAt: time },
      { sessionStartedAt: time + 1 },
      { projectionExpiresAt: time + 60_001 },
    ]) {
      assert.throws(() => projectionSnapshot({ ...packet, ...patch }, 0, 100));
    }
    const short = projectionSnapshot(
      { ...packet, projectionExpiresAt: time + 5_000 },
      0,
      100,
    );
    assert.equal(projectionValidity(short, 5_000), "projection_expired");
    const delayed = projectionSnapshot(packet, 0, 46_000);
    assert.equal(projectionValidity(delayed, 46_000), "credential_expired");
  });
});

test("actual HTTP headers, exact assets, origin, cookie isolation and query removal", async () => {
  const server = createProjectorServer("http://127.0.0.1");
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const url = `http://127.0.0.1:${server.address().port}`;
  const fetch = (path, options = {}) =>
    new Promise((resolve, reject) => {
      const call = request(
        url + path,
        {
          method: options.method,
          headers: {
            Host: "127.0.0.1",
            Origin: options.origin || "http://127.0.0.1",
          },
        },
        (response) => {
          response.resume();
          resolve({
            status: response.statusCode,
            headers: new Headers(response.headers),
          });
        },
      );
      call.on("error", reject);
      call.end();
    });
  try {
    const page = await fetch("/");
    assert.equal(page.status, 200);
    const config = JSON.parse(
      await readFile(new URL("../firebase.json", import.meta.url), "utf8"),
    );
    for (const { key, value } of config.hosting.headers[0].headers) {
      if (key === "Strict-Transport-Security")
        assert.equal(value, "max-age=31536000");
      else assert.equal(page.headers.get(key), value);
    }
    assert.equal(page.headers.get("Strict-Transport-Security"), null);
    const csp = page.headers.get("Content-Security-Policy");
    assert.ok(
      csp.includes("script-src 'self'") &&
        csp.includes("frame-ancestors 'none'") &&
        !csp.includes("unsafe"),
    );
    const redirect = await fetch("/?code=sample");
    assert.equal(redirect.status, 303);
    assert.equal(redirect.headers.get("location"), "/");
    const current = "/api/projection/current";
    assert.equal((await fetch(current)).status, 405);
    assert.equal(
      (await fetch(current, { method: "POST", origin: "http://example.test" }))
        .status,
      403,
    );
    const missing = await fetch(current, { method: "POST" });
    assert.equal(missing.status, 401);
    assert.match(
      missing.headers.get("set-cookie"),
      /HttpOnly; SameSite=Strict; Path=\/api\/projection; Max-Age=0$/,
    );
    assert.equal((await fetch("/package-lock.json")).status, 404);
    assert.equal((await fetch("/qrcode.mjs")).status, 200);
  } finally {
    server.close();
    await once(server, "close");
  }
});
