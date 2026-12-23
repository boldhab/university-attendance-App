const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const {
  assertOnlineEnvironment,
  createProjectorAdapterApp,
  resolveAdapterConfig,
} = require("../local-projector-adapter.cjs");

function requestJson(server, method, path, body) {
  return new Promise((resolve, reject) => {
    const addr = server.address();
    const payload = body === undefined ? undefined : JSON.stringify(body);
    const req = http.request(
      {
        hostname: "127.0.0.1",
        port: addr.port,
        path,
        method,
        headers: payload
          ? {
              "content-type": "application/json",
              "content-length": Buffer.byteLength(payload),
            }
          : {},
      },
      (res) => {
        let data = "";
        res.on("data", (chunk) => (data += chunk));
        res.on("end", () => {
          resolve({ status: res.statusCode, body: JSON.parse(data) });
        });
      }
    );
    req.on("error", reject);
    if (payload) req.write(payload);
    req.end();
  });
}

test("routes only exchangeAttendanceProjection and readAttendanceProjection and preserves rawBody", async () => {
  const app = createProjectorAdapterApp({
    exchangeAttendanceProjection: (req, res) => {
      res.status(200).json({
        route: "exchange",
        hasRawBody: Buffer.isBuffer(req.rawBody),
        rawLength: req.rawBody.length,
        code: req.body.code,
      });
    },
    readAttendanceProjection: (req, res) => {
      res.status(200).json({
        route: "read",
        hasRawBody: Buffer.isBuffer(req.rawBody),
        token: req.body.token,
      });
    },
  });

  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  try {
    const exchange = await requestJson(server, "POST", "/exchangeAttendanceProjection", {
      code: "abc",
    });
    assert.equal(exchange.status, 200);
    assert.equal(exchange.body.route, "exchange");
    assert.equal(exchange.body.hasRawBody, true);
    assert.ok(exchange.body.rawLength > 0);
    assert.equal(exchange.body.code, "abc");

    const read = await requestJson(server, "POST", "/readAttendanceProjection", {
      token: "xyz",
    });
    assert.equal(read.status, 200);
    assert.equal(read.body.route, "read");
    assert.equal(read.body.hasRawBody, true);
    assert.equal(read.body.token, "xyz");

    const rejectedWrite = await requestJson(server, "POST", "/approveStudent", {
      studentUid: "u1",
    });
    assert.equal(rejectedWrite.status, 404);
    assert.equal(rejectedWrite.body.error, "not_found");

    const rejectedGet = await requestJson(server, "GET", "/readAttendanceProjection");
    assert.equal(rejectedGet.status, 404);
    assert.equal(rejectedGet.body.error, "not_found");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("assertOnlineEnvironment rejects emulator environment variables", () => {
  assert.throws(() => assertOnlineEnvironment({ FUNCTIONS_EMULATOR: "true" }));
  assert.throws(() =>
    assertOnlineEnvironment({ FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099" })
  );
  assert.throws(() =>
    assertOnlineEnvironment({ FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080" })
  );
  assert.doesNotThrow(() =>
    assertOnlineEnvironment({ GCLOUD_PROJECT: "attendify-e8b91" })
  );
});

test("resolveAdapterConfig requires attendify-e8b91 and valid port on 127.0.0.1", () => {
  assert.throws(() => resolveAdapterConfig({}), /attendify-e8b91/);
  assert.throws(
    () => resolveAdapterConfig({ GCLOUD_PROJECT: "demo-attendify" }),
    /attendify-e8b91/
  );
  assert.throws(
    () => resolveAdapterConfig({ GOOGLE_CLOUD_PROJECT: "other-project" }),
    /attendify-e8b91/
  );
  assert.throws(
    () =>
      resolveAdapterConfig({
        GCLOUD_PROJECT: "attendify-e8b91",
        GOOGLE_CLOUD_PROJECT: "other-project",
      }),
    /attendify-e8b91/
  );

  for (const badPort of ["80", "1023", "65536", "abc", "8080.5"]) {
    assert.throws(
      () =>
        resolveAdapterConfig({
          GCLOUD_PROJECT: "attendify-e8b91",
          PORT: badPort,
        }),
      /Invalid adapter port/
    );
  }

  assert.deepEqual(resolveAdapterConfig({ GCLOUD_PROJECT: "attendify-e8b91" }), {
    host: "127.0.0.1",
    port: 8080,
    projectId: "attendify-e8b91",
  });

  assert.deepEqual(
    resolveAdapterConfig({
      GOOGLE_CLOUD_PROJECT: "attendify-e8b91",
      PORT: "9090",
    }),
    {
      host: "127.0.0.1",
      port: 9090,
      projectId: "attendify-e8b91",
    }
  );
});

test("web-projector resolveProjectorUpstream and resolveProjectorStartupConfig support online and emulator modes", async () => {
  const {
    resolveProjectorStartupConfig,
    resolveProjectorUpstream,
  } = await import("../../web-projector/server.mjs");

  assert.throws(
    () =>
      resolveProjectorUpstream({
        ATTENDIFY_DATA_MODE: "online",
        FIREBASE_PROJECT_ID: "attendify-e8b91",
      }),
    /ATTENDIFY_PROJECTOR_UPSTREAM/
  );

  assert.equal(
    resolveProjectorUpstream({
      ATTENDIFY_DATA_MODE: "online",
      ATTENDIFY_PROJECTOR_UPSTREAM: "http://127.0.0.1:8080",
    }),
    "http://127.0.0.1:8080/"
  );

  assert.throws(() =>
    resolveProjectorUpstream({
      ATTENDIFY_DATA_MODE: "online",
      ATTENDIFY_PROJECTOR_UPSTREAM: "ftp://127.0.0.1:8080",
    })
  );

  assert.deepEqual(
    resolveProjectorStartupConfig({
      ATTENDIFY_DATA_MODE: "online",
      ATTENDIFY_PROJECTOR_UPSTREAM: "http://127.0.0.1:8080",
    }),
    {
      host: "127.0.0.1",
      port: 3210,
      origin: "http://127.0.0.1:3210",
      upstream: "http://127.0.0.1:8080/",
    }
  );

  assert.deepEqual(
    resolveProjectorStartupConfig({
      ATTENDIFY_ENV: "emulator",
      ATTENDIFY_PROJECTOR_PORT: "4100",
    }),
    {
      host: "127.0.0.1",
      port: 4100,
      origin: "http://127.0.0.1:4100",
      upstream: "http://127.0.0.1:5001/demo-attendify/us-central1/",
    }
  );

  assert.throws(() => resolveProjectorStartupConfig({}));
});
