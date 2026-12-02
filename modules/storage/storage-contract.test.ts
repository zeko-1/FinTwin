import { Buffer } from "node:buffer";
import { createClient } from "@supabase/supabase-js";
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it, vi } from "vitest";
import type { StorageAdapter } from "./adapter";
import {
  contractFixtures,
  fixtureCompanyId,
  missingRecordId,
} from "./contract-fixture";
import { storageForSession } from "./mode";

type Harness = {
  companyId: string;
  open: () => StorageAdapter;
  close: () => void | Promise<void>;
};

function storageContract(prepare: () => Harness | Promise<Harness>) {
  it(
    "uses the same validated, append-only workflow, decision lists and complete export",
    { timeout: 90_000 },
    async () => {
      const { companyId, open, close } = await prepare();
      try {
        const adapter = open();
        const initial = await adapter.exportCompany(companyId);
        if (
          initial.snapshots.length ||
          initial.scenarios.length ||
          initial.runs.length
        )
          throw new Error(
            "The contract test requires an empty, dedicated fictional company.",
          );
        expect(initial.companyId).toBe(companyId);
        const {
          snapshot,
          revised,
          preview,
          baseline,
          decision,
          saved,
          edited,
          first,
          rerun,
        } = contractFixtures(companyId);

        expect(await adapter.getSnapshot(missingRecordId)).toBeNull();
        expect(await adapter.getScenario(missingRecordId)).toBeNull();
        expect(await adapter.getRun(missingRecordId)).toBeNull();
        await adapter.saveSnapshot(snapshot);
        await adapter.saveScenario(baseline);
        await adapter.saveScenario(preview);
        await adapter.saveRun(first);

        const reopened = open();
        const original = await reopened.getSnapshot(snapshot.id);
        const originalResult = await reopened.getRun(first.id);
        expect(original).toStrictEqual(snapshot);
        expect(originalResult).toStrictEqual(first);
        expect(Object.isFrozen(original?.transactions[0])).toBe(true);
        expect(Object.isFrozen(originalResult?.tested.months[0])).toBe(true);
        expect(await reopened.getScenario(baseline.id)).toStrictEqual(baseline);
        expect(await reopened.getScenario(preview.id)).toStrictEqual(preview);
        expect(await reopened.listScenarios(companyId)).toStrictEqual([]);
        expect(await reopened.exportCompany(companyId)).toStrictEqual({
          companyId,
          snapshots: [snapshot],
          scenarios: [preview, baseline],
          runs: [first],
        });

        await expect(
          reopened.saveSnapshot({ ...snapshot, reserve: 50 }),
        ).rejects.toThrow("storage_duplicate_id");
        await expect(
          reopened.saveRun({ ...first, engineVersion: "4.0.0" }),
        ).rejects.toThrow("storage_duplicate_id");
        await expect(
          reopened.saveSnapshot({
            ...snapshot,
            id: missingRecordId,
            openingCash: 0.5,
          }),
        ).rejects.toThrow("storage_invalid_record");
        await expect(
          reopened.saveScenario({ ...preview, name: "" }),
        ).rejects.toThrow("storage_invalid_record");
        await expect(
          reopened.saveRun({
            ...first,
            id: missingRecordId,
            engineVersion: "",
          }),
        ).rejects.toThrow("storage_invalid_record");
        expect(await reopened.getSnapshot(missingRecordId)).toBeNull();
        expect(await reopened.getScenario(preview.id)).toStrictEqual(preview);
        expect(await reopened.getRun(missingRecordId)).toBeNull();

        await reopened.saveScenario(decision);
        expect(await reopened.listScenarios(companyId)).toStrictEqual([
          decision,
        ]);
        await reopened.saveScenario(saved);
        expect(await reopened.listScenarios(companyId)).toStrictEqual([
          saved,
          decision,
        ]);
        await reopened.saveScenario(edited);
        await reopened.saveSnapshot(revised);
        await reopened.saveRun(rerun);

        const latest = open();
        expect(await latest.getSnapshot(snapshot.id)).toStrictEqual(snapshot);
        expect(await latest.getRun(first.id)).toStrictEqual(first);
        expect(await latest.getScenario(preview.id)).toStrictEqual(edited);
        expect(await latest.getRun(rerun.id)).toStrictEqual(rerun);
        expect(await latest.listSnapshots(companyId)).toStrictEqual([
          revised,
          snapshot,
        ]);
        expect(await latest.listScenarios(companyId)).toStrictEqual([
          edited,
          decision,
        ]);
        expect(await latest.listRuns(preview.id)).toStrictEqual([rerun, first]);
        expect(await latest.listRuns(decision.id)).toStrictEqual([]);
        expect(await latest.exportCompany(companyId)).toStrictEqual({
          companyId,
          snapshots: [revised, snapshot],
          scenarios: [decision, edited, baseline],
          runs: [rerun, first],
        });
      } finally {
        await close();
      }
    },
  );
}

describe("StorageAdapter contract - IndexedDB", () => {
  storageContract(() => {
    vi.stubGlobal("indexedDB", new IDBFactory());
    return {
      companyId: fixtureCompanyId,
      open: () => storageForSession({ mode: "demo" }),
      close: () => {
        vi.unstubAllGlobals();
      },
    };
  });
});

it("keeps demo and signed-in records separate even with identical company and record IDs", async () => {
  vi.stubGlobal("indexedDB", new IDBFactory());
  try {
    const companyId = fixtureCompanyId;
    const { snapshot } = contractFixtures(companyId);
    const demoRecord = { ...snapshot, openingCash: 250 };
    const origin = "https://storage-contract.invalid";
    let signedRow: object | null = null;
    const fetch = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = new URL(input instanceof Request ? input.url : input);
        if (url.origin !== origin || url.pathname !== "/rest/v1/snapshots")
          throw new Error("Unexpected mocked storage request.");
        const method =
          init?.method ?? (input instanceof Request ? input.method : "GET");
        if (method === "POST") {
          const body =
            typeof init?.body === "string"
              ? init.body
              : input instanceof Request
                ? await input.text()
                : "";
          const row: unknown = JSON.parse(body);
          if (typeof row !== "object" || row === null)
            throw new Error("Expected a snapshot payload.");
          signedRow = { ...row, created_by: missingRecordId };
          return new Response(null, { status: 201 });
        }
        if (
          method !== "GET" ||
          url.searchParams.get("id") !== `eq.${snapshot.id}` ||
          url.searchParams.get("company_id") !== `eq.${companyId}`
        )
          throw new Error("Missing mocked request scope.");
        return Response.json(signedRow ? [signedRow] : []);
      },
    );
    const client = createClient(origin, "sb_publishable_fixture_only", {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      global: { fetch },
    });
    const demo = storageForSession({ mode: "demo" });
    const signedIn = storageForSession({
      mode: "signed-in",
      client,
      companyId,
    });
    await demo.saveSnapshot(demoRecord);
    expect(await signedIn.getSnapshot(snapshot.id)).toBeNull();
    await signedIn.saveSnapshot(snapshot);
    expect(await signedIn.getSnapshot(snapshot.id)).toStrictEqual(snapshot);
    await expect(signedIn.clearAll()).rejects.toThrow(
      "storage_clear_demo_only",
    );
    const demoAgain = storageForSession({ mode: "demo" });
    expect(await demoAgain.listSnapshots(companyId)).toStrictEqual([
      demoRecord,
    ]);
    expect(fetch).toHaveBeenCalledTimes(3);
  } finally {
    vi.unstubAllGlobals();
  }
});

function isPublicApiKey(key: string) {
  if (/^sb_publishable_[A-Za-z0-9_-]+$/u.test(key)) return true;
  const parts = key.split(".");
  if (parts.length !== 3) return false;
  try {
    const claims: unknown = JSON.parse(
      Buffer.from(parts[1], "base64url").toString("utf8"),
    );
    return (
      typeof claims === "object" &&
      claims !== null &&
      "role" in claims &&
      claims.role === "anon"
    );
  } catch {
    return false;
  }
}

async function signedCompany(): Promise<Harness> {
  const {
    FINTWIN_TEST_SUPABASE_URL: url,
    FINTWIN_TEST_SUPABASE_KEY: key,
    FINTWIN_TEST_SUPABASE_EMAIL: email,
    FINTWIN_TEST_SUPABASE_PASSWORD: password,
    FINTWIN_TEST_SUPABASE_COMPANY_ID: companyId,
  } = process.env;
  if (!url || !key || !email || !password || !companyId)
    throw new Error(
      "Set the five FINTWIN_TEST_SUPABASE_* fixture variables for the live contract.",
    );
  if (!isPublicApiKey(key))
    throw new Error(
      "The live contract requires a publishable or legacy anon API key.",
    );
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u.test(companyId))
    throw new Error("The fixture company ID must be a lowercase UUID.");
  const target = URL.parse(url);
  if (
    !target ||
    target.username ||
    target.password ||
    target.search ||
    target.hash ||
    target.pathname !== "/" ||
    !(
      target.protocol === "https:" ||
      (target.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(target.hostname))
    )
  )
    throw new Error(
      "The fixture URL must be an HTTPS project origin or a loopback origin.",
    );

  const client = createClient(target.origin, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  const session = await client.auth
    .signInWithPassword({ email, password })
    .catch(() => null);
  if (!session?.data.session || session.error)
    throw new Error(
      "Could not sign in to the fictional contract-test account.",
    );
  return {
    companyId,
    open: () => storageForSession({ mode: "signed-in", client, companyId }),
    // This only ends the test session. The caller owns cleanup of the dedicated fixture company.
    close: async () => {
      await client.auth.signOut({ scope: "local" }).catch(() => undefined);
    },
  };
}

describe.skipIf(process.env.FINTWIN_TEST_SUPABASE !== "1")(
  "StorageAdapter contract - signed-in Supabase",
  () => {
    storageContract(signedCompany);
  },
);
