import { strict as assert } from "node:assert";
import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

test("Next.js refuses a client import of the actual Firebase Admin module", () => {
  const root = process.cwd();
  const fixture = mkdtempSync(join(tmpdir(), "attendify-boundary-"));
  try {
    mkdirSync(join(fixture, "app"));
    symlinkSync(
      join(root, "node_modules"),
      join(fixture, "node_modules"),
      "dir",
    );
    for (const file of ["admin.ts", "environment.ts"]) {
      copyFileSync(join(root, "src/lib/firebase", file), join(fixture, file));
    }
    writeFileSync(
      join(fixture, "package.json"),
      JSON.stringify({ name: "attendify-boundary", private: true }),
    );
    writeFileSync(
      join(fixture, "app/layout.jsx"),
      "export default function Layout({children}) {return <html><body>{children}</body></html>}",
    );
    writeFileSync(
      join(fixture, "app/page.jsx"),
      '"use client"; import { getAdminFirebaseApp } from "../admin"; export default function Page() { return <button onClick={getAdminFirebaseApp}>Test</button>; }',
    );
    assert.throws(
      () =>
        execFileSync(
          process.execPath,
          [join(root, "node_modules/next/dist/bin/next"), "build", "--webpack"],
          {
            cwd: fixture,
            encoding: "utf8",
            env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
            stdio: ["ignore", "pipe", "pipe"],
            timeout: 240_000,
          },
        ),
      (error) => {
        const output = String(error.stdout) + String(error.stderr);
        return (
          error.status !== 0 &&
          /server-only/.test(output) &&
          /Client Component|Server Component/i.test(output)
        );
      },
    );
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
});
