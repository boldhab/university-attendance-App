import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import {
  accountContextSchema,
  contractVersion,
  departmentCatalogSchema,
} from "../src/lib/api/contracts";
import {
  browserFirebaseConfig,
  demoProject,
  onlineAuthEndpoint,
  serverFirebaseAuthConfig,
  serverFirebaseProject,
} from "../src/lib/firebase/environment";
import contract from "../../docs/architecture/schema-v1.json";

const browserEnv = {
  NEXT_PUBLIC_ATTENDIFY_DATA_MODE: "emulator",
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: demoProject,
  NEXT_PUBLIC_FIREBASE_API_KEY: "demo-test",
  NEXT_PUBLIC_FIREBASE_APP_ID: "demo-web-test",
  NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL: "http://127.0.0.1:9099",
  NEXT_PUBLIC_FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080",
};
const serverEnv = {
  ATTENDIFY_DATA_MODE: "emulator",
  FIREBASE_PROJECT_ID: demoProject,
  FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099",
  FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080",
};

test("browser Firebase is opt-in and cannot use an external project or emulator host", () => {
  expect(browserFirebaseConfig(browserEnv, "localhost").projectId).toBe(
    demoProject,
  );
  expect(() => browserFirebaseConfig({}, "localhost")).toThrow(
    "explicit emulator or online mode",
  );
  expect(() => browserFirebaseConfig(browserEnv, "example.test")).toThrow(
    "loopback",
  );
  expect(() =>
    browserFirebaseConfig(
      { ...browserEnv, NEXT_PUBLIC_FIREBASE_PROJECT_ID: "attendify-e8b91" },
      "localhost",
    ),
  ).toThrow("demo project");
  expect(() =>
    browserFirebaseConfig(
      {
        ...browserEnv,
        NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL:
          "http://localhost.example.test:9099",
      },
      "localhost",
    ),
  ).toThrow("demo project");
  expect(() =>
    browserFirebaseConfig(
      { ...browserEnv, NEXT_PUBLIC_FIRESTORE_EMULATOR_HOST: "127.0.0.1:8081" },
      "localhost",
    ),
  ).toThrow("demo project");
  expect(() =>
    browserFirebaseConfig(
      { ...browserEnv, NEXT_PUBLIC_FIREBASE_API_KEY: "cloud-test" },
      "localhost",
    ),
  ).toThrow("synthetic");
});

test("Admin Firebase requires both emulator hosts and rejects credential overrides", () => {
  expect(serverFirebaseProject(serverEnv)).toBe(demoProject);
  expect(() => serverFirebaseProject({})).toThrow(
    "explicit emulator or online mode",
  );
  expect(() =>
    serverFirebaseProject({ ...serverEnv, FIRESTORE_EMULATOR_HOST: undefined }),
  ).toThrow("both loopback emulators");
  expect(() =>
    serverFirebaseProject({ ...serverEnv, GCLOUD_PROJECT: "attendify-e8b91" }),
  ).toThrow("conflicting projects");
  expect(() =>
    serverFirebaseProject({
      ...serverEnv,
      GOOGLE_APPLICATION_CREDENTIALS: "/synthetic/service-account.json",
    }),
  ).toThrow("credential overrides");
  expect(() =>
    serverFirebaseProject({ ...serverEnv, FIREBASE_CONFIG: "{}" }),
  ).toThrow("credential overrides");
});

test("serverFirebaseAuthConfig selects emulator or online endpoints and rejects invalid config", () => {
  expect(serverFirebaseAuthConfig(serverEnv)).toEqual({
    mode: "emulator",
    projectId: demoProject,
    endpoint: "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts",
    apiKey: "demo-web-api",
  });

  const onlineServerEnv = {
    ATTENDIFY_DATA_MODE: "online",
    FIREBASE_PROJECT_ID: "attendify-e8b91",
    NEXT_PUBLIC_FIREBASE_API_KEY: "synthetic-online-api-key",
  };
  expect(serverFirebaseAuthConfig(onlineServerEnv)).toEqual({
    mode: "online",
    projectId: "attendify-e8b91",
    endpoint: onlineAuthEndpoint,
    apiKey: "synthetic-online-api-key",
  });

  expect(() => serverFirebaseAuthConfig({})).toThrow(
    "explicit emulator or online mode",
  );
  expect(() =>
    serverFirebaseAuthConfig({
      ...onlineServerEnv,
      NEXT_PUBLIC_FIREBASE_API_KEY: undefined,
    }),
  ).toThrow("NEXT_PUBLIC_FIREBASE_API_KEY");
  expect(() =>
    serverFirebaseAuthConfig({
      ...onlineServerEnv,
      NEXT_PUBLIC_FIREBASE_API_KEY: "demo-web-api",
    }),
  ).toThrow("NEXT_PUBLIC_FIREBASE_API_KEY");
  expect(() =>
    serverFirebaseAuthConfig({
      ...onlineServerEnv,
      FIREBASE_PROJECT_ID: demoProject,
    }),
  ).toThrow("non-demo FIREBASE_PROJECT_ID");
  expect(() =>
    serverFirebaseAuthConfig({
      ...onlineServerEnv,
      FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099",
    }),
  ).toThrow("must not set emulator hosts");
});

test("API validators match ATT-16 and reject unknown authorization values", () => {
  expect(contractVersion).toBe(contract.version);
  expect([...accountContextSchema.shape.role.options].sort()).toEqual(
    [...contract.enums.role].sort(),
  );
  expect([...accountContextSchema.shape.status.options].sort()).toEqual(
    [...contract.enums.accountStatus].sort(),
  );
  expect(
    accountContextSchema.safeParse({
      uid: "demo-user",
      role: "owner",
      status: "active",
    }).success,
  ).toBe(false);
  expect(
    accountContextSchema.safeParse({
      uid: "demo-user",
      role: "admin",
      status: "approved",
    }).success,
  ).toBe(false);
  expect(
    departmentCatalogSchema.parse({
      departments: [{ id: "demo", name: "Demo" }],
    }).departments,
  ).toHaveLength(1);
});

test("design system text and control borders meet their contrast thresholds", () => {
  const pairs = [
    ["--foreground", "--background", 4.5],
    ["--primary-foreground", "--primary", 4.5],
    ["--muted-foreground", "--workspace-bg", 4.5],
    ["--accent-foreground", "--accent", 4.5],
    ["--success", "--success-soft", 4.5],
    ["--warning", "--warning-soft", 4.5],
    ["--destructive", "--background", 4.5],
    ["--input", "--background", 3],
    ["--ring", "--background", 3],
  ] as const;
  const stylesheet = readFileSync("src/styles/globals.css", "utf8");
  function luminance(token: string) {
    const hex = new RegExp(`${token}: #([a-f0-9]{6});`).exec(stylesheet)?.[1];
    if (!hex) throw new Error(`Missing color token ${token}`);
    const weights = [0.2126, 0.7152, 0.0722] as const;
    return weights.reduce((sum, weight, index) => {
      const value = parseInt(hex.slice(index * 2, index * 2 + 2), 16) / 255;
      return (
        sum +
        weight *
          (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
      );
    }, 0);
  }
  for (const [foreground, background, threshold] of pairs) {
    const values = [luminance(foreground), luminance(background)];
    expect(
      (Math.max(...values) + 0.05) / (Math.min(...values) + 0.05),
      foreground,
    ).toBeGreaterThanOrEqual(threshold);
  }
});
