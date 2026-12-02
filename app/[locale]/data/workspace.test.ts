import { IDBFactory } from "fake-indexeddb";
import { afterEach, expect, it, vi } from "vitest";
import { DEMO_DISTRIBUTOR_SNAPSHOT } from "@/fixtures/saudi-distributor";
import { createIndexedDbAdapter } from "@/modules/storage";
import {
  loadLatest,
  newWorkspaceStore,
  saveDraft,
  selectSource,
  updateField,
} from "./workspace";

afterEach(() => vi.unstubAllGlobals());

it("saves a first manual snapshot and appends changes without touching the demo", async () => {
  vi.stubGlobal("indexedDB", new IDBFactory());
  const storage = createIndexedDbAdapter();
  const demo = DEMO_DISTRIBUTOR_SNAPSHOT;
  await storage.saveSnapshot(demo);
  const access = { companyId: "a1a2ea56-d792-4571-bcd7-3009cfee2107", storage };
  const store = newWorkspaceStore();
  await loadLatest(store, access);
  expect(store.getState().latest).toBeNull();

  selectSource(store, "manual");
  updateField(store, "asOfDate", "2025-03-31");
  updateField(store, "openingCash", "1250.50");
  updateField(store, "reserve", "250");
  await saveDraft(store, access);
  expect(store.getState().notice).toBe("saved");
  const first = store.getState().latest;
  expect(first).toMatchObject({
    companyId: access.companyId,
    openingCash: 125_050,
    reserve: 25_000,
  });

  selectSource(store, "manual");
  updateField(store, "openingCash", "1400");
  await saveDraft(store, access);
  expect(store.getState().latest).toMatchObject({
    openingCash: 140_000,
    parentSnapshotId: first?.id,
  });
  expect(await storage.getSnapshot(first!.id)).toEqual(first);
  expect(await storage.listSnapshots(demo.companyId)).toEqual([demo]);
});
