export async function runSeedSteps(steps, ctx) {
  const results = [];
  for (const step of steps) {
    const label = step.name;
    if (ctx.dryRun) {
      ctx.log(`[dry-run] ${label}`);
      results.push({ name: label, status: "dry-run" });
      continue;
    }
    ctx.log(`[seed] ${label}`);
    try {
      const outcome = await step.run(ctx);
      results.push({ name: label, status: "applied", outcome });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      ctx.log(`[failed] ${label}: ${message}`);
      results.push({ name: label, status: "failed", error: message });
      const summaryError = new Error(`Seeding stopped at "${label}": ${message}`);
      summaryError.results = results;
      throw summaryError;
    }
  }
  return results;
}
