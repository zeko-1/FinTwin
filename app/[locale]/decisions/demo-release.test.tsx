import { Buffer, resolveObjectURL } from "node:buffer";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import type { ReactElement } from "react";
import { IDBFactory } from "fake-indexeddb";
import { createTranslator, NextIntlClientProvider } from "next-intl";
import { afterEach, expect, it, vi } from "vitest";
import type { AppLocale } from "@/app/locales";
import {
  DEMO_DELAYED_RECEIPT_ID as receiptId,
  DEMO_DISTRIBUTOR_SNAPSHOT as fixture,
} from "@/fixtures/saudi-distributor";
import ar from "@/messages/ar.json";
import en from "@/messages/en.json";
import { formatSar } from "@/modules/cash-engine/money";
import { LabComparison } from "@/modules/cash-lab/comparison";
import { reportFontFiles } from "@/modules/reports/pdf-text";
import { PrintReport } from "@/modules/reports/print-report";
import { downloadReport } from "@/modules/reports/report-document";
import type { ReportSource } from "@/modules/reports/report-model";
import type { TranslateReport } from "@/modules/reports/result-content";
import { createIndexedDbAdapter } from "@/modules/storage";
import { loadDashboard } from "../dashboard/baseline";
import { monthLabel } from "../dashboard/labels";
import {
  getWorkspaceStore,
  loadLatest,
  saveDraft,
  selectSource,
  updateRow,
} from "../data/workspace";
import { parseDraft, sampleDraft } from "../lab/draft";
import {
  loadLabSnapshot,
  runLabPreview,
  saveLabDecision,
} from "../lab/preview";
import { rerunSavedDecision } from "../lab/rerun";
import { loadReportSource } from "../_lib/report-source";
import { DecisionSummary } from "./decision-summary";
import { getSavedDecision, listDecisionHistory } from "./history";

const { renderToStaticMarkup } = createRequire(import.meta.url)(
  "react-dom/server",
) as { renderToStaticMarkup(element: ReactElement): string };
const messages = { ar, en };
const locales = ["ar", "en"] as const;

function localized(locale: AppLocale) {
  const t = createTranslator({
    locale,
    messages: messages[locale],
    onError(error) {
      throw error;
    },
  });
  const translate: TranslateReport = (key, values) =>
    t(key as Parameters<typeof t>[0], values);
  const money = (value: number) => formatSar(value, locale);
  const render = (element: ReactElement) =>
    renderToStaticMarkup(
      <NextIntlClientProvider
        locale={locale}
        messages={messages[locale]}
        timeZone="UTC"
      >
        {element}
      </NextIntlClientProvider>,
    );
  return { translate, money, render };
}

async function downloadFrom(source: ReportSource, locale: AppLocale) {
  const link = { href: "", download: "", click: vi.fn(), remove: vi.fn() };
  const append = vi.fn();
  const createElement = vi.fn(() => link);
  vi.stubGlobal("document", { createElement, body: { append } });

  const { money, translate } = localized(locale);
  await downloadReport({ source, locale, money, translate });
  expect(createElement).toHaveBeenCalledWith("a");
  expect(append).toHaveBeenCalledWith(link);
  expect(link.click).toHaveBeenCalledOnce();
  expect(link.remove).toHaveBeenCalledOnce();
  expect(link.download).toBe(`fintwin-${locale}-${source.run.id}.pdf`);
  const blob = resolveObjectURL(link.href);
  expect(blob?.type).toBe("application/pdf");
  if (!blob) throw new Error("Expected a PDF object URL");
  const pdf = Buffer.from(await blob.arrayBuffer()).toString("latin1");
  expect(pdf).toMatch(/^%PDF-/u);
  expect(pdf).toMatch(/\/Count 1\b/u);
  expect(pdf).toContain(`/Lang (${locale})`);
  vi.runOnlyPendingTimers();
  expect(resolveObjectURL(link.href)).toBeUndefined();

  // jsPDF gives each export a random trailer identifier even with identical content.
  const id = /\/ID\s*\[\s*<[0-9a-f]+>\s*<[0-9a-f]+>\s*\]/iu;
  expect(pdf).toMatch(id);
  return createHash("sha256")
    .update(pdf.replace(id, "/ID [normalized]"), "latin1")
    .digest("hex");
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("reopens the manual 2D demo, appends a reviewed rerun, and downloads unchanged original PDFs in both locales", { timeout: 20_000 }, async () => {
  vi.stubGlobal("indexedDB", new IDBFactory());
  vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
  vi.setSystemTime(new Date("2025-04-01T12:00:00Z"));
  const fontPaths: string[] = Object.values(reportFontFiles).map(
    (name) => `/fonts/${name}`,
  );
  const fetch = vi.fn(async (path: string) => {
    if (!fontPaths.includes(path)) return new Response(null, { status: 503 });
    return new Response(Uint8Array.from(readFileSync(`public${path}`)));
  });
  vi.stubGlobal("fetch", fetch);

  const storage = createIndexedDbAdapter();
  const data = getWorkspaceStore();
  await loadLatest(data);
  expect(data.getState()).toMatchObject({ phase: "ready", latest: null });
  expect(await loadDashboard(storage)).toBeNull();
  selectSource(data, "demo");
  expect(await loadLabSnapshot(storage)).toBeNull();
  await saveDraft(data);
  expect(data.getState().notice).toBe("saved");
  const original = await loadLabSnapshot(storage);
  if (!original) throw new Error("Missing confirmed demo snapshot");
  expect(original.transactions).toEqual(fixture.transactions);

  const baseline = await loadDashboard(storage);
  expect(baseline?.run.baseline).toMatchObject({
    minBalance: 12_500_000,
    firstBreachMonth: null,
  });
  const { overrides } = parseDraft(sampleDraft(original), original);
  if (!overrides) throw new Error("Invalid manual demo edits");
  const first = await runLabPreview(storage, original, overrides);
  expect(await loadDashboard(storage)).toEqual(baseline);
  expect(await storage.listScenarios(fixture.companyId)).toEqual([]);
  expect(first).toMatchObject({
    tested: { minBalance: 5_800_000, firstBreachMonth: 1 },
    options: expect.arrayContaining([
      expect.objectContaining({ movableMonth: 2, feasible: false }),
    ]),
    recommended: { movableMonth: 3, plan: { minBalance: 10_800_000 } },
    nextStep: { action: "defer" },
  });

  const { scenario } = await saveLabDecision(storage, first.id);
  const reopened = createIndexedDbAdapter();
  expect(await getSavedDecision(reopened, scenario.id)).toEqual(scenario);
  expect(await listDecisionHistory(reopened, scenario.id)).toEqual([first]);
  const firstSource = await loadReportSource(reopened, first.id, "Demo");
  const firstPdf = new Map<AppLocale, string>();
  for (const locale of locales) {
    const { render, money, translate } = localized(locale);
    const comparison = render(
      <LabComparison
        run={first}
        mode="minimum"
        month={1}
        optionMonth={null}
        rtl={locale === "ar"}
        money={money}
        formatAxis={String}
        label={(offset) => monthLabel(original.asOfDate, offset, locale)}
        chooseMonth={vi.fn()}
        chooseMinimum={vi.fn()}
        chooseAlternative={vi.fn()}
      />,
    );
    expect(comparison).toContain('data-tank-state="checking"');
    expect(comparison).toContain(translate("lab.result.loadingTanks"));
    expect(comparison).not.toContain(translate("lab.result.chartLabel"));
    expect(comparison).toContain(translate("dashboard.tableTitle"));
    expect(comparison).not.toContain("<canvas");
    const decision = render(
      <DecisionSummary
        scenario={scenario}
        run={first}
        snapshotAsOfDate={original.asOfDate}
        locale={locale}
      />,
    );
    const viewer = render(
      <DecisionSummary
        scenario={scenario}
        run={first}
        snapshotAsOfDate={firstSource.asOfDate}
        locale={locale}
        canRerun={false}
        allowRemoteExplanation={false}
        loadSourceAction={async () => firstSource}
      />,
    );
    expect(viewer).toContain(translate("report.download"));
    expect(viewer).not.toContain(`/${locale}/lab?rerun=`);
    const print = render(
      <PrintReport
        source={firstSource}
        locale={locale}
        money={money}
        translate={translate}
      />,
    );
    expect(print).toContain(`dir="${locale === "ar" ? "rtl" : "ltr"}"`);
    for (const value of [
      money(5_800_000),
      money(10_800_000),
      money(10_000_000),
      "2025/06/20",
      translate("decision.defer.headline", { purchaseMonth: 3 }),
    ]) {
      expect(decision).toContain(value);
      expect(print).toContain(value);
    }
    firstPdf.set(locale, await downloadFrom(firstSource, locale));
  }

  vi.setSystemTime(new Date("2025-04-02T12:00:00Z"));
  const edited = getWorkspaceStore();
  await loadLatest(edited);
  selectSource(edited, "manual");
  updateRow(edited, receiptId, "expectedDate", "2025-07-20");
  expect(await loadLabSnapshot(reopened)).toEqual(original);
  await saveDraft(edited);
  expect(edited.getState().notice).toBe("saved");
  const latest = await loadLabSnapshot(reopened);
  expect(latest?.parentSnapshotId).toBe(original.id);
  if (!latest) throw new Error("Missing confirmed changed snapshot");

  await expect(
    rerunSavedDecision(reopened, scenario.id, original.id),
  ).resolves.toMatchObject({
    kind: "review",
    review: {
      blocked: false,
      receiptChanges: [
        { id: receiptId, oldDate: "2025-06-20", newDate: "2025-07-20" },
      ],
    },
  });
  expect(await listDecisionHistory(reopened, scenario.id)).toEqual([first]);
  const rerun = await rerunSavedDecision(reopened, scenario.id, latest.id);
  if (rerun.kind !== "saved")
    throw new Error("Missing explicitly confirmed rerun");
  expect(rerun.run).toMatchObject({
    scenarioId: scenario.id,
    snapshotId: latest.id,
    tested: { minBalance: 5_700_000 },
    recommended: { movableMonth: 4, plan: { minBalance: 10_700_000 } },
  });

  const afterReload = createIndexedDbAdapter();
  expect(await listDecisionHistory(afterReload, scenario.id)).toEqual([
    rerun.run,
    first,
  ]);
  expect(await getSavedDecision(afterReload, scenario.id)).toEqual(scenario);
  const oldSource = await loadReportSource(afterReload, first.id, "Demo");
  const changedSource = await loadReportSource(
    afterReload,
    rerun.run.id,
    "Demo",
  );
  expect(oldSource).toEqual(firstSource);
  expect(changedSource.snapshotCreatedAt).toBe(latest.createdAt);
  for (const locale of locales) {
    const { render, money, translate } = localized(locale);
    const changedPrint = render(
      <PrintReport
        source={changedSource}
        locale={locale}
        money={money}
        translate={translate}
      />,
    );
    for (const value of [
      money(5_700_000),
      money(10_700_000),
      "2025/07/20",
      translate("decision.defer.headline", { purchaseMonth: 4 }),
    ])
      expect(changedPrint).toContain(value);
    expect(await downloadFrom(oldSource, locale)).toBe(firstPdf.get(locale));
    expect(await downloadFrom(changedSource, locale)).not.toBe(
      firstPdf.get(locale),
    );
  }
  expect(fetch).toHaveBeenCalledTimes(12);
  expect(fetch.mock.calls.every(([path]) => fontPaths.includes(path))).toBe(
    true,
  );
});
