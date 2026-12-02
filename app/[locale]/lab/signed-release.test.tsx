import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { IDBFactory } from "fake-indexeddb";
import { createTranslator } from "next-intl";
import { afterEach, expect, it, vi } from "vitest";
import {
  DEMO_DELAYED_RECEIPT_ID as receiptId,
  DEMO_DISTRIBUTOR_SNAPSHOT as fixture,
} from "@/fixtures/saudi-distributor";
import ar from "@/messages/ar.json";
import en from "@/messages/en.json";
import { formatSar } from "@/modules/cash-engine/money";
import { reportFontFiles } from "@/modules/reports/pdf-text";
import { makeReportDocument } from "@/modules/reports/report-document";
import type { ReportSource } from "@/modules/reports/report-model";
import { snapshotSchema } from "@/modules/schemas";
import { createIndexedDbAdapter } from "@/modules/storage";
import {
  getSavedDecision,
  listDecisionHistory,
  listSavedDecisions,
  readSavedDecisionSource,
} from "../decisions/history";
import { parseDraft, sampleDraft } from "./draft";
import { runLabPreview, saveLabDecision } from "./preview";
import { rerunSavedDecision } from "./rerun";

const companyId = "70000000-0000-4000-8000-000000000001";
const otherCompanyId = "70000000-0000-4000-8000-000000000002";
const fonts = {
  arabic: readFileSync(`public/fonts/${reportFontFiles.arabic}`).toString(
    "latin1",
  ),
  latin: readFileSync(`public/fonts/${reportFontFiles.latin}`).toString(
    "latin1",
  ),
};

function pdfHash(source: ReportSource, locale: "ar" | "en") {
  const t = createTranslator({ locale, messages: locale === "ar" ? ar : en });
  const report = makeReportDocument(
    {
      source,
      locale,
      money: (value) => formatSar(value, locale),
      translate: (key, values) => t(key as Parameters<typeof t>[0], values),
    },
    fonts,
  );
  const pdf = Buffer.from(report.output("arraybuffer")).toString("latin1");
  const id = /\/ID\s*\[\s*<[0-9a-f]+>\s*<[0-9a-f]+>\s*\]/iu;
  expect(pdf).toContain(`/Lang (${locale})`);
  expect(pdf).toMatch(/\/Count 1\b/u);
  expect(pdf).toMatch(id);
  return createHash("sha256")
    .update(pdf.replace(id, "/ID [normalized]"), "latin1")
    .digest("hex");
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

// Use a local test adapter to cover the UUID company branch without a live
// account. Database isolation and real browser behavior are separate checks.
it("reopens a company-scoped golden decision and preserves both archived PDFs after a rerun", async () => {
  vi.stubGlobal("indexedDB", new IDBFactory());
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2025-04-01T12:00:00Z"));
  const storage = createIndexedDbAdapter();
  const snapshot = snapshotSchema.parse({
    ...fixture,
    companyId,
    id: crypto.randomUUID(),
  });
  await storage.saveSnapshot(snapshot);
  const { overrides } = parseDraft(sampleDraft(snapshot), snapshot);
  if (!overrides) throw new Error("invalid fictional manual draft");
  const first = await runLabPreview(storage, snapshot, overrides);
  expect(await listSavedDecisions(storage, companyId)).toEqual([]);
  expect(first).toMatchObject({
    tested: { minBalance: 5_800_000, firstBreachMonth: 1 },
    recommended: { movableMonth: 3, plan: { minBalance: 10_800_000 } },
    nextStep: { action: "defer" },
  });
  const { scenario, run } = await saveLabDecision(storage, first.id, companyId);
  expect(scenario.kind).toBe("preview");
  expect(scenario.savedAt).toBeDefined();
  expect(run).toEqual(first);

  const reopened = createIndexedDbAdapter();
  expect(await getSavedDecision(reopened, scenario.id, companyId)).toEqual(
    scenario,
  );
  expect(await listDecisionHistory(reopened, scenario.id, companyId)).toEqual([
    first,
  ]);
  expect(
    await listDecisionHistory(reopened, scenario.id, otherCompanyId),
  ).toEqual([]);
  await expect(
    readSavedDecisionSource(reopened, first.id, otherCompanyId),
  ).rejects.toThrow();
  const firstSource = await readSavedDecisionSource(
    reopened,
    first.id,
    companyId,
  );
  const firstPdf = {
    ar: pdfHash(firstSource, "ar"),
    en: pdfHash(firstSource, "en"),
  };

  vi.setSystemTime(new Date("2025-04-02T12:00:00Z"));
  const latest = snapshotSchema.parse({
    ...snapshot,
    id: crypto.randomUUID(),
    parentSnapshotId: snapshot.id,
    createdAt: new Date().toISOString(),
    transactions: snapshot.transactions.map((row) =>
      row.id === receiptId ? { ...row, expectedDate: "2025-07-20" } : row,
    ),
  });
  await reopened.saveSnapshot(latest);
  const review = await rerunSavedDecision(
    reopened,
    scenario.id,
    snapshot.id,
    companyId,
  );
  expect(review).toMatchObject({
    kind: "review",
    review: {
      blocked: false,
      receiptChanges: [
        { id: receiptId, oldDate: "2025-06-20", newDate: "2025-07-20" },
      ],
    },
  });
  expect(await listDecisionHistory(reopened, scenario.id, companyId)).toEqual([
    first,
  ]);
  const second = await rerunSavedDecision(
    reopened,
    scenario.id,
    latest.id,
    companyId,
  );
  if (second.kind !== "saved")
    throw new Error("confirmed company rerun was not saved");
  expect(second.run).toMatchObject({
    snapshotId: latest.id,
    scenarioId: scenario.id,
    tested: { minBalance: 5_700_000 },
    recommended: { movableMonth: 4, plan: { minBalance: 10_700_000 } },
  });
  expect(await listDecisionHistory(reopened, scenario.id, companyId)).toEqual([
    second.run,
    first,
  ]);
  expect(await getSavedDecision(reopened, scenario.id, companyId)).toEqual(
    scenario,
  );
  const original = await readSavedDecisionSource(reopened, first.id, companyId);
  const rerun = await readSavedDecisionSource(
    reopened,
    second.run.id,
    companyId,
  );
  expect(original).toEqual(firstSource);
  expect(rerun.run).toEqual(second.run);
  expect(rerun.snapshotCreatedAt).toBe(latest.createdAt);
  for (const locale of ["ar", "en"] as const) {
    expect(pdfHash(original, locale)).toBe(firstPdf[locale]);
    expect(pdfHash(rerun, locale)).not.toBe(firstPdf[locale]);
  }
});
