import { createRequire } from "node:module";
import type { ReactNode } from "react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import {
  DEMO_DISTRIBUTOR_SNAPSHOT,
  DEMO_GROWTH_OVERRIDES,
} from "@/fixtures/saudi-distributor";
import ar from "@/messages/ar.json";
import en from "@/messages/en.json";
import { runScenario } from "@/modules/cash-engine";
import { formatSar } from "@/modules/cash-engine/money";
import { LabComparison } from "@/modules/cash-lab/comparison";
import {
  comparisonView,
  nextReplayMonth,
  timelineKeyMonth,
  type ComparisonMode,
} from "@/modules/cash-lab/comparison-view";
import type { RunResult } from "@/modules/schemas";
import { canRenderTanks } from "@/modules/cash-lab/tank-stage";
import { monthLabel } from "../dashboard/labels";

const require = createRequire(import.meta.url);
const { renderToStaticMarkup } = require("react-dom/server") as {
  renderToStaticMarkup: (node: ReactNode) => string;
};

const snapshot = DEMO_DISTRIBUTOR_SNAPSHOT;
const run = runScenario(
  snapshot,
  {
    id: "t13-demo-scenario",
    companyId: snapshot.companyId,
    snapshotId: snapshot.id,
    name: "Cash Lab fixture",
    overrides: DEMO_GROWTH_OVERRIDES,
    createdAt: snapshot.createdAt,
  },
  { id: "t13-demo-run", ranAt: snapshot.createdAt, confirmedByUser: true },
);

function view(
  mode: ComparisonMode,
  month = 1,
  option: number | null = null,
  stored: RunResult = run,
) {
  const comparison = comparisonView(stored, month, option, mode);
  if (!comparison) throw new Error("Fixture should contain a cash reserve");
  return comparison;
}

function render(
  locale: "ar" | "en",
  stored: RunResult,
  mode: ComparisonMode,
  month = 1,
  optionMonth: number | null = null,
  canReview = true,
) {
  return renderToStaticMarkup(
    <NextIntlClientProvider
      locale={locale}
      timeZone="UTC"
      messages={locale === "ar" ? ar : en}
    >
      <LabComparison
        run={stored}
        mode={mode}
        month={month}
        optionMonth={optionMonth}
        rtl={locale === "ar"}
        money={(value) => formatSar(value, locale)}
        formatAxis={String}
        label={(offset) => monthLabel(snapshot.asOfDate, offset, locale)}
        chooseMonth={vi.fn()}
        chooseMinimum={vi.fn()}
        chooseAlternative={vi.fn()}
        reviewAlternative={canReview ? vi.fn() : undefined}
      />
    </NextIntlClientProvider>,
  );
}

describe("Cash Lab comparison from the stored run", () => {
  it("keeps the 2D path when the WebGL context is missing or cannot be created", () => {
    expect(
      canRenderTanks(
        () => ({ getContext: () => null }) as unknown as HTMLCanvasElement,
      ),
    ).toBe(false);
    expect(
      canRenderTanks(() => {
        throw new Error("WebGL unavailable");
      }),
    ).toBe(false);
    const loseContext = vi.fn();
    const getContext = vi.fn(() => ({
      isContextLost: () => false,
      getExtension: () => ({ loseContext }),
    }));
    expect(
      canRenderTanks(() => ({ getContext }) as unknown as HTMLCanvasElement),
    ).toBe(true);
    expect(getContext).toHaveBeenCalledWith("webgl2");
    expect(loseContext).toHaveBeenCalledOnce();
  });
  it("uses the tested and recommended six-month minima and one reserve", () => {
    const summary = view("minimum");
    expect(summary.option?.movableMonth).toBe(3);
    expect(summary.tested).toMatchObject({
      value: 5_800_000,
      month: 2,
      belowReserve: true,
    });
    expect(summary.compared).toMatchObject({
      value: 10_800_000,
      month: 2,
      belowReserve: false,
    });
    expect(summary.reserve).toBe(10_000_000);
    expect(summary.tested.fill).toBeLessThan(summary.reserveFill);
    expect(summary.compared?.fill).toBeGreaterThan(summary.reserveFill);
  });

  it("scrubs both balances on the same month and never rescales on a new date or option", () => {
    const summary = view("minimum");
    for (const { movableMonth, plan } of run.options) {
      for (const { month, closing } of run.tested.months) {
        const current = view("month", month, movableMonth);
        expect(current.tested).toMatchObject({ month, value: closing });
        expect(current.compared).toMatchObject({
          month,
          value: plan.months[month - 1].closing,
        });
        expect(current.reserveFill).toBe(summary.reserveFill);
      }
    }
  });

  it("keeps a negative number readable when the tank has no visible liquid", () => {
    const negative = {
      ...run,
      tested: { ...run.tested, minBalance: -2_500_000 },
    };
    expect(view("minimum", 1, null, negative).tested).toMatchObject({
      value: -2_500_000,
      fill: 0,
      belowReserve: true,
    });
    expect(render("en", negative, "minimum")).toContain(
      formatSar(-2_500_000, "en"),
    );
  });

  it.each(["ar", "en"] as const)(
    "renders the accessible chart and table without WebGL in %s",
    (locale) => {
      const copy = locale === "ar" ? ar : en;
      const html = render(locale, run, "minimum");
      expect(html).toContain(copy.lab.result.minimum);
      expect(html).toContain(formatSar(5_800_000, locale));
      expect(html).toContain(formatSar(10_800_000, locale));
      expect(html).toContain(formatSar(10_000_000, locale));
      expect(html).toContain(copy.lab.result.chartLabel);
      expect(html).toContain(copy.dashboard.tableTitle);
      expect(html.indexOf(copy.lab.result.tested)).toBeLessThan(
        html.indexOf(formatSar(10_800_000, locale)),
      );
    },
  );

  it.each(["ar", "en"] as const)(
    "keeps one purchase picker and a separate six-month projection timeline in %s",
    (locale) => {
      const copy = locale === "ar" ? ar : en;
      const option = run.options.find(({ movableMonth }) => movableMonth === 2);
      if (!option) throw new Error("Missing the fixture's month 2 option");
      const html = render(locale, run, "month", 1, option.movableMonth);
      const options = html.match(
        /<div class="lab-options"[^>]*>([\s\S]*?)<\/div>/u,
      );
      const buttons =
        options?.[1].match(/<button\b[^>]*>[\s\S]*?<\/button>/gu) ?? [];
      expect(buttons).toHaveLength(run.options.length);
      const selected = buttons.filter((button) =>
        button.includes('aria-pressed="true"'),
      );
      expect(selected).toHaveLength(1);
      expect(selected[0]).toContain(
        copy.lab.result.alternativeMonth.replace("{month}", "2"),
      );
      expect(selected[0]).not.toContain(copy.lab.result.recommended);
      expect(options?.[0]).toContain(copy.lab.result.recommended);

      const review = html.match(
        /<div class="lab-option-actions">([\s\S]*?)<\/div>/u,
      );
      expect(review?.[1]).toContain('type="button"');
      expect(review?.[1]).toContain(copy.lab.result.reviewPurchase);
      expect(review?.[1]).toContain(copy.lab.result.previewOnly);
      expect(html.indexOf('class="lab-option-actions"')).toBeLessThan(
        html.indexOf('class="lab-timeline"'),
      );
      expect(html).not.toMatch(/lab-purchase-preview|\bdraggable=|<select\b/u);

      const timeline = html.match(
        /<div class="lab-months"[^>]*>([\s\S]*?)<\/div>/u,
      );
      expect(timeline?.[1].match(/<button\b/gu)).toHaveLength(6);
      expect(timeline?.[1]).toContain('data-month="1" aria-pressed="true"');
      expect(html).toContain(copy.lab.result.playReplay);
      expect(html).toContain(copy.lab.result.showMinimum);
      const balances = html.slice(
        html.indexOf('class="lab-stage-values"'),
        html.indexOf('class="lab-legend"'),
      );
      expect(balances).toContain(
        formatSar(run.tested.months[0].closing, locale),
      );
      expect(balances).toContain(
        formatSar(option.plan.months[0].closing, locale),
      );
      const readOnly = render(
        locale,
        run,
        "month",
        1,
        option.movableMonth,
        false,
      );
      expect(readOnly).not.toContain("lab-option-review");
    },
  );

  it("opens the selected risky month and renders its receipts, payments and drivers", () => {
    const risky = run.tested.months[1];
    const html = render("en", run, "month", risky.month);
    expect(html).toContain('id="lab-tested-breach-2" open=""');
    expect(html).toContain(en.dashboard.receipts);
    for (const amount of [risky.receipts, risky.payments])
      expect(html).toContain(formatSar(amount, "en"));
    for (const driver of run.tested.breaches?.find(
      ({ month }) => month === risky.month,
    )?.drivers ?? [])
      expect(html).toContain(driver.label);
  });

  it("advances replay in chronological order and handles visual arrow direction", () => {
    const months = run.tested.months.map(({ month }) => month);
    expect(months.map((month) => nextReplayMonth(months, month))).toEqual([
      2,
      3,
      4,
      5,
      6,
      null,
    ]);
    expect(timelineKeyMonth(months, 2, "ArrowLeft", true)).toBe(3);
    expect(timelineKeyMonth(months, 2, "ArrowLeft", false)).toBe(1);
    expect(timelineKeyMonth(months, 6, "ArrowLeft", true)).toBe(6);
    expect(timelineKeyMonth(months, 4, "Home", true)).toBe(1);
    expect(timelineKeyMonth(months, 4, "End", false)).toBe(6);
  });
});
