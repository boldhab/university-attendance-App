export const demoProject = "demo-attendify";
export const authHost = "127.0.0.1:9099";
export const firestoreHost = "127.0.0.1:8080";
export const onlineAuthEndpoint =
  "https://identitytoolkit.googleapis.com/v1/accounts";

type Environment = Record<string, string | undefined>;

export function browserFirebaseConfig(env: Environment, hostname: string) {
  const mode = env.NEXT_PUBLIC_ATTENDIFY_DATA_MODE;
  if (mode === "emulator") {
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
    return { mode: "emulator" as const, apiKey, appId, projectId: demoProject };
  }

  if (mode === "online") {
    if (
      env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL ||
      env.NEXT_PUBLIC_FIRESTORE_EMULATOR_HOST
    ) {
      throw new Error(
        "Firebase online browser configuration must not set emulator hosts.",
      );
    }
    const projectId = env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
    const apiKey = env.NEXT_PUBLIC_FIREBASE_API_KEY;
    const appId = env.NEXT_PUBLIC_FIREBASE_APP_ID;
    if (!projectId || projectId === demoProject) {
      throw new Error(
        "Firebase online browser configuration requires a non-demo project ID.",
      );
    }
    if (!apiKey || apiKey.startsWith("demo-") || !appId || appId.startsWith("demo-")) {
      throw new Error(
        "Firebase online browser configuration requires valid non-demo API and app IDs.",
      );
    }
    const authDomain =
      env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || `${projectId}.firebaseapp.com`;
    return { mode: "online" as const, apiKey, appId, projectId, authDomain };
  }

  throw new Error(
    "Firebase browser access requires explicit emulator or online mode.",
  );
}

export function serverFirebaseProject(env: Environment) {
  const mode = env.ATTENDIFY_DATA_MODE;
  if (mode === "emulator") {
    if (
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

  if (mode === "online") {
    if (env.FIREBASE_AUTH_EMULATOR_HOST || env.FIRESTORE_EMULATOR_HOST) {
      throw new Error(
        "Firebase Admin online mode must not set emulator hosts.",
      );
    }
    const projectId = env.FIREBASE_PROJECT_ID;
    if (!projectId || projectId === demoProject) {
      throw new Error(
        "Firebase Admin online mode requires a non-demo FIREBASE_PROJECT_ID.",
      );
    }
    if (
      [env.GCLOUD_PROJECT, env.GOOGLE_CLOUD_PROJECT].some(
        (id) => id && id !== projectId,
      )
    ) {
      throw new Error(
        "Firebase Admin rejects conflicting GCLOUD_PROJECT / GOOGLE_CLOUD_PROJECT values.",
      );
    }
    return projectId;
  }

  throw new Error(
    "Firebase Admin requires explicit emulator or online mode.",
  );
}

export function serverFirebaseAuthConfig(env: Environment) {
  const projectId = serverFirebaseProject(env);
  if (env.ATTENDIFY_DATA_MODE === "emulator") {
    return {
      mode: "emulator" as const,
      projectId,
      endpoint: `http://${authHost}/identitytoolkit.googleapis.com/v1/accounts`,
      apiKey: "demo-web-api",
    };
  }

  const apiKey = env.NEXT_PUBLIC_FIREBASE_API_KEY;
  if (!apiKey || apiKey.startsWith("demo-")) {
    throw new Error(
      "Firebase Auth online mode requires a valid non-demo NEXT_PUBLIC_FIREBASE_API_KEY.",
    );
  }

  return {
    mode: "online" as const,
    projectId,
    endpoint: onlineAuthEndpoint,
    apiKey,
  };
}
