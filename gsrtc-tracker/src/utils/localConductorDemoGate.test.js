import assert from "node:assert/strict";
import test from "node:test";
import { isLocalConductorDemoBuild } from "./localConductorDemoGate.js";

function createStorage() {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  };
}

test("local conductor demo is enabled only on the development server", () => {
  assert.equal(isLocalConductorDemoBuild({ command: "serve", mode: "development" }), true);
  assert.equal(isLocalConductorDemoBuild({ command: "serve", mode: "production" }), false);
  assert.equal(isLocalConductorDemoBuild({ command: "build", mode: "production" }), false);
  assert.equal(isLocalConductorDemoBuild({ command: "build", mode: "development" }), false);
});

test("production build mode sends demo IDs through backend auth, not local demo auth", async () => {
  globalThis.__LOCAL_CONDUCTOR_DEMO_ENABLED__ = isLocalConductorDemoBuild({ command: "build", mode: "production" });
  const { loginLocalConductor, CURRENT_LOCAL_CONDUCTOR_KEY } = await import("./localConductorAuth.js?production-test");
  const storage = createStorage();
  let apiCalls = 0;
  const api = {
    async post() {
      apiCalls += 1;
      const error = new Error("Synthetic unauthorized response");
      error.status = 401;
      throw error;
    },
  };
  const result = await loginLocalConductor(
    { employeeId: "LOCAL-C001", password: "user-entered-value" },
    { api, storage }
  );

  assert.equal(apiCalls, 1);
  assert.equal(result.ok, false);
  assert.equal(storage.getItem(CURRENT_LOCAL_CONDUCTOR_KEY), null);
  delete globalThis.__LOCAL_CONDUCTOR_DEMO_ENABLED__;
});

test("development local demo signs in without a password or backend request", async () => {
  globalThis.__LOCAL_CONDUCTOR_DEMO_ENABLED__ = isLocalConductorDemoBuild({ command: "serve", mode: "development" });
  const { loginLocalConductor, LOCAL_CONDUCTOR_TOKEN_KEY } = await import("./localConductorAuth.js?development-test");
  const { CONDUCTOR_TOKEN_KEY, CURRENT_CONDUCTOR_KEY } = await import("./conductorAuth.js");
  const { default: apiClient } = await import("./apiClient.js");
  const storage = createStorage();
  storage.setItem(CONDUCTOR_TOKEN_KEY, "prior-backend-conductor-token");
  storage.setItem(CURRENT_CONDUCTOR_KEY, JSON.stringify({ employeeId: "BACKEND-C001" }));
  storage.setItem(LOCAL_CONDUCTOR_TOKEN_KEY, "prior-local-token");
  const previousStorage = globalThis.localStorage;
  globalThis.localStorage = storage;
  let apiCalls = 0;
  const api = { async post() { apiCalls += 1; throw new Error("API must not be called"); } };
  const result = await loginLocalConductor(
    { employeeId: "LOCAL-C001", password: "" },
    { api, storage }
  );

  assert.equal(globalThis.__LOCAL_CONDUCTOR_DEMO_ENABLED__, true);
  assert.equal(result.ok, true);
  assert.equal(apiCalls, 0);
  assert.equal(result.conductor.isLocalDemo, true);
  assert.equal(Object.hasOwn(result.conductor, "password"), false);
  assert.equal(Object.hasOwn(result.conductor, "passwordHash"), false);
  assert.equal(storage.getItem(CONDUCTOR_TOKEN_KEY), null);
  assert.equal(storage.getItem(CURRENT_CONDUCTOR_KEY), null);
  assert.equal(storage.getItem(LOCAL_CONDUCTOR_TOKEN_KEY), null);
  assert.equal(apiClient.getToken("/conductor/trips"), null);
  if (previousStorage === undefined) delete globalThis.localStorage;
  else globalThis.localStorage = previousStorage;
  delete globalThis.__LOCAL_CONDUCTOR_DEMO_ENABLED__;
});

test("local conductor login rejects intercity backend accounts", async () => {
  globalThis.__LOCAL_CONDUCTOR_DEMO_ENABLED__ = false;
  const { loginLocalConductor, LOCAL_CONDUCTOR_TOKEN_KEY, CURRENT_LOCAL_CONDUCTOR_KEY } = await import("./localConductorAuth.js?local-role-test");
  const { CONDUCTOR_TOKEN_KEY, CURRENT_CONDUCTOR_KEY } = await import("./conductorAuth.js");
  const storage = createStorage();
  const api = { async post() { return { success: true, token: "intercity-token", conductor: { conductorType: "INTERCITY" } }; } };
  const result = await loginLocalConductor({ employeeId: "STAFF-001", password: "submitted" }, { api, storage });

  assert.equal(result.ok, false);
  assert.equal(storage.getItem(LOCAL_CONDUCTOR_TOKEN_KEY), null);
  assert.equal(storage.getItem(CURRENT_LOCAL_CONDUCTOR_KEY), null);
  assert.equal(storage.getItem(CONDUCTOR_TOKEN_KEY), null);
  assert.equal(storage.getItem(CURRENT_CONDUCTOR_KEY), null);
  delete globalThis.__LOCAL_CONDUCTOR_DEMO_ENABLED__;
});

test("local backend authentication replaces any stale intercity token", async () => {
  globalThis.__LOCAL_CONDUCTOR_DEMO_ENABLED__ = false;
  const { loginLocalConductor, LOCAL_CONDUCTOR_TOKEN_KEY } = await import("./localConductorAuth.js?local-backend-role-test");
  const { CONDUCTOR_TOKEN_KEY, CURRENT_CONDUCTOR_KEY } = await import("./conductorAuth.js");
  const storage = createStorage();
  storage.setItem(CONDUCTOR_TOKEN_KEY, "stale-intercity-token");
  storage.setItem(CURRENT_CONDUCTOR_KEY, JSON.stringify({ employeeId: "INTERCITY-001" }));
  const api = { async post() { return { success: true, token: "current-local-token", conductor: { conductorType: "LOCAL", employeeId: "LOCAL-002" } }; } };
  const result = await loginLocalConductor({ employeeId: "LOCAL-002", password: "submitted" }, { api, storage });

  assert.equal(result.ok, true);
  assert.equal(storage.getItem(CONDUCTOR_TOKEN_KEY), null);
  assert.equal(storage.getItem(CURRENT_CONDUCTOR_KEY), null);
  assert.equal(storage.getItem(LOCAL_CONDUCTOR_TOKEN_KEY), "current-local-token");
  delete globalThis.__LOCAL_CONDUCTOR_DEMO_ENABLED__;
});
