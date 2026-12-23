import { createRequire } from "node:module";
import { resolveSeederConfig } from "../config/env.mjs";
import { runSeedSteps } from "../seeders/engine.mjs";
import { buildPhase4Steps } from "../seeders/phase4-academic-identity.mjs";
import { buildPhase5Steps } from "../seeders/phase5-attendance-workflows.mjs";

const require = createRequire(
  new URL("../../../functions/package.json", import.meta.url)
);

async function main() {
  const config = resolveSeederConfig(process.env, process.argv.slice(2));
  const ctx = {
    ...config,
    log: (msg) => console.log(msg),
    auth: null,
    db: null,
  };

  if (!config.dryRun) {
    const { getApps, initializeApp } = require("firebase-admin/app");
    const { getAuth } = require("firebase-admin/auth");
    const { getFirestore } = require("firebase-admin/firestore");
    const app = getApps()[0] ?? initializeApp({ projectId: config.projectId });
    ctx.auth = getAuth(app);
    ctx.db = getFirestore(app);
  }

  const steps = [...buildPhase4Steps(), ...buildPhase5Steps()];

  await runSeedSteps(steps, ctx);
  console.log(`Seeder finished (project: ${config.projectId}, dryRun: ${config.dryRun}).`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
