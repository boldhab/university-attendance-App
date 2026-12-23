const REQUIRED_PROJECT_ID = "attendify-e8b91";

export function resolveSeederConfig(env = process.env, argv = process.argv.slice(2)) {
  if (
    env.FUNCTIONS_EMULATOR === "true" ||
    env.FIREBASE_AUTH_EMULATOR_HOST ||
    env.FIRESTORE_EMULATOR_HOST
  ) {
    throw new Error("Refusing to run seeder: emulator environment variables must be unset.");
  }

  if (
    (env.GCLOUD_PROJECT !== undefined && env.GCLOUD_PROJECT !== REQUIRED_PROJECT_ID) ||
    (env.GOOGLE_CLOUD_PROJECT !== undefined &&
      env.GOOGLE_CLOUD_PROJECT !== REQUIRED_PROJECT_ID)
  ) {
    throw new Error(
      `Refusing to run seeder: GCLOUD_PROJECT and GOOGLE_CLOUD_PROJECT must equal ${REQUIRED_PROJECT_ID} when set.`
    );
  }

  const projectId = env.GCLOUD_PROJECT || env.GOOGLE_CLOUD_PROJECT;
  if (projectId !== REQUIRED_PROJECT_ID) {
    throw new Error(
      `Refusing to run seeder: GCLOUD_PROJECT or GOOGLE_CLOUD_PROJECT must equal ${REQUIRED_PROJECT_ID}.`
    );
  }

  const dryRun = argv.includes("--dry-run");
  return { projectId, dryRun };
}
