import { createClient } from "@supabase/supabase-js";
import { IDBFactory } from "fake-indexeddb";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  contractFixtures,
  fixtureCompanyId,
  missingRecordId,
} from "./contract-fixture";
import { storageForSession } from "./mode";
import { runToRow, snapshotToRow } from "./supabase-rows";
import { appendCompanySnapshots, createSupabaseAdapter } from "./supabase";

const origin = "https://storage.example.invalid";
const companyId = fixtureCompanyId;
const otherCompanyId = "70000000-0000-4000-8000-000000000002";
const actor = "70000000-0000-4000-8000-000000000010";
const { snapshot, revised, preview, first } = contractFixtures(companyId);
const sheet = { ...snapshotToRow(snapshot), created_by: actor };

// Exercise the real SDK query/response contract without talking to a database.
// Postgres tenant policies are independently covered by the T16 SQL tests.
function storageWithResponse(reply: (url: URL) => unknown) {
  const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    if (url.origin !== origin || !url.pathname.startsWith("/rest/v1/"))
      throw new Error("Unexpected contract test request");
    const output = reply(url);
    return output instanceof Response ? output : Response.json(output);
  });
  const client = createClient(origin, "mock-public-key-for-sdk-tests", {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: { fetch },
  });
  return { client, fetch, storage: createSupabaseAdapter(client, companyId) };
}

describe("Supabase adapter safe reads and mode boundaries", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("uses company filters and rejects a corrupt single row while keeping valid list entries", async () => {
    const corrupt = { ...sheet, id: missingRecordId, reserve: -1 };
    const reply = vi.fn((url: URL) =>
      url.searchParams.has("id") ? [corrupt] : [sheet, corrupt],
    );
    const { storage } = storageWithResponse(reply);
    await expect(storage.getSnapshot(corrupt.id)).resolves.toBeNull();
    await expect(storage.listSnapshots(companyId)).resolves.toEqual([snapshot]);
    const urls = reply.mock.calls.map(([url]) => url);
    expect(urls.map((url) => url.pathname)).toEqual([
      "/rest/v1/snapshots",
      "/rest/v1/snapshots",
    ]);
    expect(
      urls.every(
        (url) => url.searchParams.get("company_id") === `eq.${companyId}`,
      ),
    ).toBe(true);
    expect(urls[0].searchParams.get("id")).toBe(`eq.${corrupt.id}`);
  });

  it("never returns a row whose company, lookup ID or scenario disagrees with the query", async () => {
    const foreign = { ...sheet, company_id: otherCompanyId };
    const unexpectedRun = {
      ...runToRow({ ...first, scenarioId: missingRecordId }),
      created_by: actor,
    };
    const { storage } = storageWithResponse((url) => {
      if (url.pathname.endsWith("/runs")) return [unexpectedRun];
      const id = url.searchParams.get("id");
      if (id === `eq.${snapshot.id}`) return [foreign];
      if (id === `eq.${revised.id}`) return [sheet];
      return [foreign];
    });
    await expect(storage.getSnapshot(snapshot.id)).resolves.toBeNull();
    await expect(storage.getSnapshot(revised.id)).resolves.toBeNull();
    await expect(storage.listSnapshots(companyId)).resolves.toEqual([]);
    await expect(storage.listRuns(preview.id)).resolves.toEqual([]);
  });

  it("rejects incomplete exports if any record is corrupt", async () => {
    const { storage } = storageWithResponse((url) => {
      if (url.pathname.endsWith("/companies")) return [{ id: companyId }];
      if (url.pathname.endsWith("/snapshots"))
        return [sheet, { ...sheet, id: missingRecordId, opening_cash: "12.5" }];
      return [];
    });
    await expect(storage.exportCompany(companyId)).rejects.toThrow(
      /^storage_corrupt_record$/u,
    );
  });

  it("does not query or delete when a caller supplies foreign scope or requests signed-in clearing", async () => {
    const { storage, fetch } = storageWithResponse(() => []);
    await expect(storage.listSnapshots(otherCompanyId)).resolves.toEqual([]);
    await expect(storage.listScenarios(otherCompanyId)).resolves.toEqual([]);
    await expect(storage.getSnapshot("demo-id")).resolves.toBeNull();
    await expect(storage.exportCompany(otherCompanyId)).rejects.toThrow(
      /^storage_company_mismatch$/u,
    );
    await expect(
      storage.saveSnapshot({ ...snapshot, companyId: otherCompanyId }),
    ).rejects.toThrow(/^storage_company_mismatch$/u);
    await expect(
      storage.saveRun({ ...first, companyId: otherCompanyId }),
    ).rejects.toThrow(/^storage_company_mismatch$/u);
    await expect(storage.clearAll()).rejects.toThrow(
      /^storage_clear_demo_only$/u,
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it("keeps identically keyed records isolated when selecting storage by session", async () => {
    vi.stubGlobal("indexedDB", new IDBFactory());
    const { client, fetch } = storageWithResponse(() => [sheet]);
    const demo = storageForSession({ mode: "demo" });
    const signed = storageForSession({ mode: "signed-in", client, companyId });
    const localOnly = { ...snapshot, reserve: snapshot.reserve + 1 };
    await demo.saveSnapshot(localOnly);
    await expect(demo.getSnapshot(snapshot.id)).resolves.toEqual(localOnly);
    expect(fetch).not.toHaveBeenCalled();
    await expect(signed.getSnapshot(snapshot.id)).resolves.toEqual(snapshot);
    expect(fetch).toHaveBeenCalledOnce();
    await demo.clearAll();
    await expect(demo.getSnapshot(snapshot.id)).resolves.toBeNull();
    expect(fetch).toHaveBeenCalledOnce();
    await expect(signed.getSnapshot(snapshot.id)).resolves.toEqual(snapshot);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("appends a validated batch with one insert and rejects foreign rows before sending anything", async () => {
    const { client, fetch } = storageWithResponse(
      () => new Response(null, { status: 201 }),
    );
    await expect(
      appendCompanySnapshots(client, companyId, [
        snapshot,
        { ...revised, companyId: otherCompanyId },
      ]),
    ).rejects.toThrow("storage_company_mismatch");
    expect(fetch).not.toHaveBeenCalled();

    await appendCompanySnapshots(client, companyId, [snapshot, revised]);
    expect(fetch).toHaveBeenCalledOnce();
    const request = new Request(...fetch.mock.calls[0]);
    expect(request.method).toBe("POST");
    expect(await request.json()).toEqual([
      snapshotToRow(snapshot),
      snapshotToRow(revised),
    ]);
  });
});
