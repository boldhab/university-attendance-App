const express = require("express");
const {
  exchangeAttendanceProjection,
  readAttendanceProjection,
} = require("./lib/index.js");

function assertOnlineEnvironment(env = process.env) {
  if (
    env.FUNCTIONS_EMULATOR === "true" ||
    env.FIREBASE_AUTH_EMULATOR_HOST ||
    env.FIRESTORE_EMULATOR_HOST
  ) {
    throw new Error("Refusing to start: emulator environment variables must be unset.");
  }
}

function createProjectorAdapterApp(handlers = {
  exchangeAttendanceProjection,
  readAttendanceProjection,
}) {
  const app = express();

  app.use(
    express.json({
      limit: "2kb",
      verify: (req, _res, buf) => {
        req.rawBody = buf;
      },
    })
  );

  app.post("/exchangeAttendanceProjection", handlers.exchangeAttendanceProjection);
  app.post("/readAttendanceProjection", handlers.readAttendanceProjection);

  app.use((_req, res) => {
    res.status(404).json({ error: "not_found" });
  });

  return app;
}

const REQUIRED_PROJECT_ID = "attendify-e8b91";

function resolveAdapterConfig(env = process.env) {
  assertOnlineEnvironment(env);

  if (
    (env.GCLOUD_PROJECT !== undefined && env.GCLOUD_PROJECT !== REQUIRED_PROJECT_ID) ||
    (env.GOOGLE_CLOUD_PROJECT !== undefined &&
      env.GOOGLE_CLOUD_PROJECT !== REQUIRED_PROJECT_ID)
  ) {
    throw new Error(
      `Refusing to start: GCLOUD_PROJECT and GOOGLE_CLOUD_PROJECT must equal ${REQUIRED_PROJECT_ID} when set.`
    );
  }

  const projectId = env.GCLOUD_PROJECT || env.GOOGLE_CLOUD_PROJECT;
  if (projectId !== REQUIRED_PROJECT_ID) {
    throw new Error(
      `Refusing to start: GCLOUD_PROJECT or GOOGLE_CLOUD_PROJECT must equal ${REQUIRED_PROJECT_ID}.`
    );
  }

  const port = Number(env.PORT ?? "8080");
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    throw new Error("Invalid adapter port: must be an integer between 1024 and 65535.");
  }

  return { host: "127.0.0.1", port, projectId };
}

if (require.main === module) {
  let config;
  try {
    config = resolveAdapterConfig(process.env);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }

  const app = createProjectorAdapterApp();
  app.listen(config.port, config.host, () => {
    console.log(
      `Projector adapter listening on http://${config.host}:${config.port} (project: ${config.projectId})`
    );
  });
}

module.exports = {
  assertOnlineEnvironment,
  createProjectorAdapterApp,
  resolveAdapterConfig,
};
