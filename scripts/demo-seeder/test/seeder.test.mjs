import test from "node:test";
import assert from "node:assert/strict";
import { resolveSeederConfig } from "../config/env.mjs";
import {
  DEMO_OWNER_TAG,
  isOwnedAuthUser,
  isOwnedFirestoreDoc,
  safeSetOwnedDoc,
} from "../config/ownership.mjs";
import { ensureAuthUser } from "../seeders/phase4-academic-identity.mjs";
import { runSeedSteps } from "../seeders/engine.mjs";
import { runReset } from "../reset/reset.mjs";

test("resolveSeederConfig enforces attendify-e8b91 and rejects emulator/conflicting env", () => {
  assert.throws(() => resolveSeederConfig({}, []), /attendify-e8b91/);
  assert.throws(
    () => resolveSeederConfig({ GCLOUD_PROJECT: "demo-attendify" }, []),
    /attendify-e8b91/
  );
  assert.throws(
    () =>
      resolveSeederConfig(
        { GCLOUD_PROJECT: "attendify-e8b91", GOOGLE_CLOUD_PROJECT: "other" },
        []
      ),
    /attendify-e8b91/
  );
  assert.throws(
    () =>
      resolveSeederConfig(
        { GCLOUD_PROJECT: "attendify-e8b91", FUNCTIONS_EMULATOR: "true" },
        []
      ),
    /emulator/
  );

  assert.deepEqual(
    resolveSeederConfig({ GCLOUD_PROJECT: "attendify-e8b91" }, ["--dry-run"]),
    { projectId: "attendify-e8b91", dryRun: true }
  );
  assert.deepEqual(
    resolveSeederConfig({ GOOGLE_CLOUD_PROJECT: "attendify-e8b91" }, []),
    { projectId: "attendify-e8b91", dryRun: false }
  );
});

test("runSeedSteps executes in order, respects dryRun, and reports partial failures safely", async () => {
  const logs = [];
  let executed = 0;
  const steps = [
    {
      name: "departments",
      run: async () => {
        executed += 1;
        return { count: 2 };
      },
    },
    {
      name: "users",
      run: async () => {
        executed += 1;
        return { count: 4 };
      },
    },
  ];

  const dryResults = await runSeedSteps(steps, {
    dryRun: true,
    log: (m) => logs.push(m),
  });
  assert.equal(executed, 0);
  assert.deepEqual(dryResults, [
    { name: "departments", status: "dry-run" },
    { name: "users", status: "dry-run" },
  ]);

  const liveResults = await runSeedSteps(steps, {
    dryRun: false,
    log: (m) => logs.push(m),
  });
  assert.equal(executed, 2);
  assert.deepEqual(liveResults, [
    { name: "departments", status: "applied", outcome: { count: 2 } },
    { name: "users", status: "applied", outcome: { count: 4 } },
  ]);

  await assert.rejects(
    () =>
      runSeedSteps(
        [
          steps[0],
          {
            name: "failing-step",
            run: async () => {
              throw new Error("simulated write failure");
            },
          },
        ],
        { dryRun: false, log: (m) => logs.push(m) }
      ),
    (err) => {
      assert.match(err.message, /failing-step/);
      assert.equal(err.results.length, 2);
      assert.equal(err.results[0].status, "applied");
      assert.equal(err.results[1].status, "failed");
      return true;
    }
  );
});

test("ownership helpers identify owned vs unowned records", () => {
  assert.equal(
    isOwnedFirestoreDoc({
      exists: true,
      get: (k) => (k === "seededBy" ? DEMO_OWNER_TAG : undefined),
    }),
    true
  );
  assert.equal(
    isOwnedFirestoreDoc({ exists: true, get: () => undefined }),
    false
  );
  assert.equal(isOwnedFirestoreDoc({ exists: false, get: () => DEMO_OWNER_TAG }), false);

  assert.equal(
    isOwnedAuthUser({ customClaims: { seededBy: DEMO_OWNER_TAG } }),
    true
  );
  assert.equal(isOwnedAuthUser({ customClaims: {} }), false);
  assert.equal(isOwnedAuthUser({}), false);
});

test("runReset deletes owned records, refuses unowned records, and is idempotent", async () => {
  const store = new Map([
    ["departments/dept-cs", { seededBy: DEMO_OWNER_TAG }],
    ["departments/real-dept", { name: "Real University Dept" }],
  ]);
  const authUsers = new Map([
    ["seed-admin-1", { uid: "seed-admin-1", customClaims: { seededBy: DEMO_OWNER_TAG } }],
    ["real-user-1", { uid: "real-user-1", customClaims: {} }],
  ]);

  const db = {
    doc: (path) => ({
      get: async () => ({
        exists: store.has(path),
        get: (field) => store.get(path)?.[field],
      }),
      delete: async () => {
        store.delete(path);
      },
    }),
  };

  const auth = {
    getUser: async (uid) => {
      const u = authUsers.get(uid);
      if (!u) {
        const err = new Error("not found");
        err.code = "auth/user-not-found";
        throw err;
      }
      return u;
    },
    deleteUser: async (uid) => {
      authUsers.delete(uid);
    },
  };

  await assert.rejects(
    () =>
      runReset({
        db,
        auth,
        docPaths: ["departments/dept-cs", "departments/real-dept"],
        authUids: ["seed-admin-1", "real-user-1"],
        log: () => {},
      }),
    (err) => {
      assert.match(err.message, /refused 1 unowned Firestore doc.*1 unowned Auth user/);
      assert.deepEqual(err.summary.deletedDocs, ["departments/dept-cs"]);
      assert.deepEqual(err.summary.refusedDocs, ["departments/real-dept"]);
      assert.deepEqual(err.summary.deletedUsers, ["seed-admin-1"]);
      assert.deepEqual(err.summary.refusedUsers, ["real-user-1"]);
      return true;
    }
  );

  // Unowned records were NOT deleted
  assert.equal(store.has("departments/real-dept"), true);
  assert.equal(authUsers.has("real-user-1"), true);

  // Repeated reset on already-deleted owned records is idempotent
  const second = await runReset({
    db,
    auth,
    docPaths: ["departments/dept-cs"],
    authUids: ["seed-admin-1"],
    log: () => {},
  });
  assert.deepEqual(second.skippedDocs, ["departments/dept-cs"]);
  assert.deepEqual(second.skippedUsers, ["seed-admin-1"]);
});

test("safeSetOwnedDoc creates missing docs, updates owned docs, and refuses unowned docs", async () => {
  const store = new Map([
    ["departments/dept-owned", { name: "Old", seededBy: DEMO_OWNER_TAG }],
    ["departments/dept-real", { name: "Real Dept" }],
  ]);

  const db = {
    doc: (path) => ({ path }),
    runTransaction: async (fn) => {
      const tx = {
        get: async (ref) => ({
          exists: store.has(ref.path),
          get: (field) => store.get(ref.path)?.[field],
        }),
        set: (ref, data) => {
          const prev = store.get(ref.path) ?? {};
          store.set(ref.path, { ...prev, ...data });
        },
      };
      return fn(tx);
    },
  };

  await safeSetOwnedDoc(db, "departments/dept-new", { name: "New Dept" });
  assert.equal(store.get("departments/dept-new").seededBy, DEMO_OWNER_TAG);

  await safeSetOwnedDoc(db, "departments/dept-owned", { name: "Updated" });
  assert.equal(store.get("departments/dept-owned").name, "Updated");
  assert.equal(store.get("departments/dept-owned").seededBy, DEMO_OWNER_TAG);

  await assert.rejects(
    () => safeSetOwnedDoc(db, "departments/dept-real", { name: "Overwrite" }),
    /Refusing to modify unowned Firestore document/
  );
  assert.equal(store.get("departments/dept-real").name, "Real Dept");
  assert.equal(store.get("departments/dept-real").seededBy, undefined);
});

test("ensureAuthUser refuses unowned users and preserves unrelated custom claims on owned users", async () => {
  const authUsers = new Map([
    [
      "seed-owned",
      {
        uid: "seed-owned",
        email: "owned@university.edu",
        customClaims: { seededBy: DEMO_OWNER_TAG, role: "teacher" },
      },
    ],
    [
      "real-user",
      {
        uid: "real-user",
        email: "real@university.edu",
        customClaims: { role: "admin" },
      },
    ],
  ]);

  const auth = {
    getUser: async (uid) => {
      const u = authUsers.get(uid);
      if (!u) {
        const err = new Error("not found");
        err.code = "auth/user-not-found";
        throw err;
      }
      return u;
    },
    updateUser: async (uid, updates) => {
      authUsers.set(uid, { ...authUsers.get(uid), ...updates });
    },
    createUser: async (data) => {
      authUsers.set(data.uid, { ...data, customClaims: {} });
    },
    setCustomUserClaims: async (uid, claims) => {
      authUsers.set(uid, { ...authUsers.get(uid), customClaims: claims });
    },
  };

  await ensureAuthUser(auth, {
    uid: "seed-owned",
    email: "owned@university.edu",
    name: "Owned User",
    status: "active",
  });
  assert.deepEqual(authUsers.get("seed-owned").customClaims, {
    role: "teacher",
    seededBy: DEMO_OWNER_TAG,
  });

  await assert.rejects(
    () =>
      ensureAuthUser(auth, {
        uid: "real-user",
        email: "real@university.edu",
        name: "Real User",
        status: "active",
      }),
    /Refusing to modify unowned Auth user/
  );
  assert.deepEqual(authUsers.get("real-user").customClaims, { role: "admin" });
});

test("ensureAuthUser creates new user, recovers from transient claim failure, and reports persistent claim failure", async () => {
  const authUsers = new Map();
  let failClaimsCount = 0;

  const auth = {
    getUser: async (uid) => {
      const u = authUsers.get(uid);
      if (!u) {
        const err = new Error("not found");
        err.code = "auth/user-not-found";
        throw err;
      }
      return u;
    },
    createUser: async (data) => {
      authUsers.set(data.uid, { ...data, customClaims: {} });
    },
    setCustomUserClaims: async (uid, claims) => {
      if (failClaimsCount > 0) {
        failClaimsCount -= 1;
        throw new Error("transient claims error");
      }
      authUsers.set(uid, { ...authUsers.get(uid), customClaims: claims });
    },
  };

  // 1. Successful creation
  await ensureAuthUser(
    auth,
    {
      uid: "seed-new-1",
      email: "new1@university.edu",
      name: "New User 1",
      status: "active",
    },
    { DEMO_SEED_USER_PASSWORD: "secret" }
  );
  assert.deepEqual(authUsers.get("seed-new-1").customClaims, {
    seededBy: DEMO_OWNER_TAG,
  });

  // 2. Transient claim failure recovers on retry
  failClaimsCount = 1;
  await ensureAuthUser(
    auth,
    {
      uid: "seed-new-2",
      email: "new2@university.edu",
      name: "New User 2",
      status: "active",
    },
    { DEMO_SEED_USER_PASSWORD: "secret" }
  );
  assert.deepEqual(authUsers.get("seed-new-2").customClaims, {
    seededBy: DEMO_OWNER_TAG,
  });

  // 3. Persistent claim failure reports partiallyCreatedUid
  failClaimsCount = 2;
  await assert.rejects(
    () =>
      ensureAuthUser(
        auth,
        {
          uid: "seed-new-3",
          email: "new3@university.edu",
          name: "New User 3",
          status: "active",
        },
        { DEMO_SEED_USER_PASSWORD: "secret" }
      ),
    (err) => {
      assert.equal(err.partiallyCreatedUid, "seed-new-3");
      assert.match(err.message, /setting ownership claims failed/);
      return true;
    }
  );
});
