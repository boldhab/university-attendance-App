export const demoProject = "demo-attendify";
export const authHost = "127.0.0.1:9099";
export const firestoreHost = "127.0.0.1:8080";

type Environment = Record<string, string | undefined>;

export function browserFirebaseConfig(env: Environment, hostname: string) {
  if (env.NEXT_PUBLIC_ATTENDIFY_DATA_MODE !== "emulator") {
    throw new Error("Firebase browser access requires explicit emulator mode.");
  }
  if (hostname !== "127.0.0.1" && hostname !== "localhost") {
    throw new Error("Firebase browser access requires a loopback page.");
  }
  if (
    env.NEXT_PUBLIC_FIREBASE_PROJECT_ID !== demoProject ||
    env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL !== `http://${authHost}` ||
    env.NEXT_PUBLIC_FIRESTORE_EMULATOR_HOST !== firestoreHost
  ) {
    throw new Error(
      "Firebase browser configuration must use the Attendify demo project and loopback emulators.",
    );
  }
  const {
    NEXT_PUBLIC_FIREBASE_API_KEY: apiKey,
    NEXT_PUBLIC_FIREBASE_APP_ID: appId,
  } = env;
  if (!apiKey?.startsWith("demo-") || !appId?.startsWith("demo-")) {
    throw new Error(
      "Firebase browser configuration requires synthetic demo-prefixed API and app IDs.",
    );
  }
  return { apiKey, appId, projectId: demoProject };
}

export function serverFirebaseProject(env: Environment) {
  if (
    env.ATTENDIFY_DATA_MODE !== "emulator" ||
    env.FIREBASE_PROJECT_ID !== demoProject ||
    env.FIREBASE_AUTH_EMULATOR_HOST !== authHost ||
    env.FIRESTORE_EMULATOR_HOST !== firestoreHost
  ) {
    throw new Error(
      "Firebase Admin requires explicit demo mode and both loopback emulators.",
    );
  }
  if (
    env.FIREBASE_CONFIG ||
    env.GOOGLE_APPLICATION_CREDENTIALS ||
    env.FIREBASE_TOKEN ||
    [env.GCLOUD_PROJECT, env.GOOGLE_CLOUD_PROJECT].some(
      (id) => id && id !== demoProject,
    )
  ) {
    throw new Error(
      "Firebase Admin rejects credential overrides and conflicting projects in demo mode.",
    );
  }
  return demoProject;
}
