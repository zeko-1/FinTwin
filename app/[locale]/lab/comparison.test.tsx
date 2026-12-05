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

function tableMonthButtons(html: string) {
  return (
    html.match(
      /<button\b[^>]*class="lab-table-month"[^>]*>[\s\S]*?<\/button>/gu,
    ) ?? []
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
    "keeps every digit and the currency together for a large balance in %s",
    (locale) => {
      const largeBalance = -Number.MAX_SAFE_INTEGER;
      const comparison = {
        ...run,
        tested: { ...run.tested, minBalance: largeBalance },
      };
      const html = render(locale, comparison, "minimum");

      expect(html).toContain(
        `<strong style="--lab-amount-characters:26"><bdi>${formatSar(largeBalance, locale)}</bdi></strong>`,
      );
    },
  );

  it.each(["ar", "en"] as const)(
    "reserves the tank stage without flashing a chart and renders the accessible table in %s",
    (locale) => {
      const copy = locale === "ar" ? ar : en;
      const html = render(locale, run, "minimum");
      expect(html).toContain(copy.lab.result.minimum);
      expect(html).toContain(formatSar(5_800_000, locale));
      expect(html).toContain(formatSar(10_800_000, locale));
      expect(html).toContain(formatSar(10_000_000, locale));
      expect(html).toContain('data-tank-state="checking"');
      expect(html).toContain(copy.lab.result.loadingTanks);
      expect(html).not.toContain(copy.lab.result.chartLabel);
      expect(html).toContain(copy.dashboard.tableTitle);
      expect(html).toContain(
        `aria-pressed="true">${copy.lab.result.showMinimum}`,
      );
      const monthButtons = tableMonthButtons(html);
      expect(monthButtons).toHaveLength(run.tested.months.length);
      expect(
        monthButtons.every((button) => button.includes('aria-pressed="false"')),
      ).toBe(true);
      expect(html.indexOf(copy.lab.result.tested)).toBeLessThan(
        html.indexOf(formatSar(10_800_000, locale)),
      );
    },
  );

  it.each(["ar", "en"] as const)(
    "shows tanks, one purchase picker, replay and six scrub dates in that order in %s",
    (locale) => {
      const copy = locale === "ar" ? ar : en;
      const month = 2;
      const option = run.options.find(({ movableMonth }) => movableMonth === 4);
      if (!option) throw new Error("Missing the fixture's month 4 option");
      const html = render(locale, run, "month", month, option.movableMonth);
      expect(html.match(/class="lab-options"/gu)).toHaveLength(1);
      const options = html.match(
        /<div class="lab-options"[^>]*>([\s\S]*?)<\/div>/u,
      );
      const buttons =
        options?.[1].match(/<button\b[^>]*>[\s\S]*?<\/button>/gu) ?? [];
      expect(buttons).toHaveLength(run.options.length);
      const selected = buttons.filter((button) =>
        button.includes('aria-checked="true"'),
      );
      expect(selected).toHaveLength(1);
      expect(selected[0]).toContain(
        copy.lab.result.monthLabel.replace(
          "{month}",
          String(option.movableMonth),
        ),
      );
      expect(selected[0]).not.toContain(copy.lab.result.recommended);
      expect(html).toContain(
        copy.lab.result.recommendedForMonth.replace(
          "{month}",
          copy.lab.result.monthLabel.replace(
            "{month}",
            String(run.recommended?.movableMonth),
          ),
        ),
      );
      expect(options?.[1]).toContain(`data-recommended="true"`);
      expect(options?.[1]).not.toMatch(/[✓✔]/u);
      expect(options?.[1]).toContain(
        monthLabel(
          snapshot.asOfDate,
          run.recommended?.movableMonth ?? 1,
          locale,
        ),
      );

      const review = html.match(
        /<div class="lab-option-actions">([\s\S]*?)<\/div>/u,
      );
      expect(review?.[1]).toContain('type="button"');
      expect(review?.[1]).toContain(copy.lab.result.reviewPurchase);
      expect(review?.[1]).toContain(copy.lab.result.previewOnly);
      expect(html).not.toMatch(/lab-purchase-preview|\bdraggable=/u);
      expect(html).toContain('class="lab-options-select"');
      expect(html).toContain('role="radiogroup"');

      const sections = [
        'class="lab-stage"',
        'class="lab-options"',
        'class="lab-option-summary',
        'class="lab-option-actions"',
        'class="lab-timeline-toolbar"',
        'class="lab-table"',
      ].map((marker) => html.indexOf(marker));
      expect(sections.every((position) => position >= 0)).toBe(true);
      expect(sections).toEqual([...sections].sort((a, b) => a - b));
      expect(html).not.toContain("lab-months");

      const toolbar = html.match(
        /<div class="lab-timeline-toolbar">([\s\S]*?)<\/div>/u,
      )?.[1];
      expect(toolbar?.match(/<button\b/gu)).toHaveLength(2);
      expect(toolbar).toContain(
        `aria-pressed="false">${copy.lab.result.showMinimum}`,
      );
      expect(toolbar).toContain(copy.lab.result.playReplay);

      const table = html.match(
        /<details class="lab-insight"([^>]*)>\s*<summary>[\s\S]*?<\/summary>\s*(<table\b[\s\S]*?<\/table>)\s*<\/details>/u,
      );
      expect(table).not.toBeNull();
      expect(table?.[1]).not.toContain("open");
      const monthButtons = tableMonthButtons(table?.[2] ?? "");
      expect(monthButtons).toHaveLength(6);
      for (const row of run.tested.months) {
        const button = monthButtons[row.month - 1];
        const date = monthLabel(snapshot.asOfDate, row.month, locale);
        expect(button).toContain('type="button"');
        expect(button).toContain(`data-month="${row.month}"`);
        expect(button).toContain(`aria-pressed="${row.month === month}"`);
        expect(button).toContain(`>${date}</button>`);
        expect(button).toContain(formatSar(row.closing, locale));
        expect(button).toContain(
          formatSar(option.plan.months[row.month - 1].closing, locale),
        );
        expect(button).toContain(formatSar(view("minimum").reserve, locale));
      }
      const balances = html.slice(
        html.indexOf('class="lab-stage-values"'),
        html.indexOf('class="lab-legend"'),
      );
      expect(balances).toContain(
        copy.dashboard.selectedMonth.replace(
          "{month}",
          monthLabel(snapshot.asOfDate, month, locale),
        ),
      );
      expect(balances).toContain(
        formatSar(run.tested.months[month - 1].closing, locale),
      );
      expect(balances).toContain(
        formatSar(option.plan.months[month - 1].closing, locale),
      );
      const readOnly = render(
        locale,
        run,
        "month",
        month,
        option.movableMonth,
        false,
      );
      expect(readOnly).not.toContain("lab-option-review");
    },
  );

  it.each(["ar", "en"] as const)(
    "summarizes each plan in a closed reserve disclosure and retains risk links in %s",
    (locale) => {
      const copy = locale === "ar" ? ar : en;
      const html = render(locale, run, "minimum");
      const disclosure = html.match(
        /<details class="lab-insight"([^>]*data-reserve-details[^>]*)><summary>([\s\S]*?)<\/summary>/u,
      );
      const first = run.tested.firstBreachMonth;
      if (first === null) throw new Error("Fixture should have a breach");
      expect(disclosure?.[1]).toBe(' data-reserve-details=""');
      expect(disclosure?.[2]).toContain(copy.lab.result.reserveMonths);
      expect(disclosure?.[2]).toContain(
        copy.lab.result.reserveFirst
          .replace("{plan}", copy.lab.result.tested)
          .replace("{month}", monthLabel(snapshot.asOfDate, first, locale)),
      );
      expect(disclosure?.[2]).toContain(
        copy.lab.result.reserveClear.replace(
          "{plan}",
          copy.lab.result.alternative,
        ),
      );
      for (const breach of run.tested.breaches ?? []) {
        expect(html).toContain(`href="#lab-tested-breach-${breach.month}"`);
        expect(html).toContain(`id="lab-tested-breach-${breach.month}"`);
      }
      expect(html).not.toContain('id="lab-alternative-breach-');
    },
  );

  it("updates warnings with the selected alternative and omits the comparison for plans without one", () => {
    const failing = run.options.find(({ feasible }) => !feasible);
    if (!failing || failing.plan.firstBreachMonth === null)
      throw new Error("Fixture should have a failing alternative");
    const html = render("en", run, "minimum", 1, failing.movableMonth);
    expect(html).toContain(
      `<span class="lab-option-warning">${en.lab.result.belowReserve}</span>`,
    );
    const gap = failing.failure?.params.shortfallHalalas;
    if (typeof gap !== "number") throw new Error("Expected stored cash gap");
    expect(html).toContain(
      en.decision.option.belowReserve
        .replace("{breachMonth}", String(failing.plan.firstBreachMonth))
        .replace("{shortfallHalalas}", formatSar(gap, "en")),
    );
    expect(html).toContain(
      en.lab.result.reserveFirst
        .replace("{plan}", en.lab.result.alternative)
        .replace(
          "{month}",
          monthLabel(snapshot.asOfDate, failing.plan.firstBreachMonth, "en"),
        ),
    );
    expect(html).toContain(
      `id="lab-alternative-breach-${failing.plan.firstBreachMonth}"`,
    );

    const onlyTested = render(
      "en",
      {
        ...run,
        tested: run.baseline,
        options: [],
        recommended: null,
      },
      "minimum",
    );
    expect(onlyTested).toContain(en.dashboard.noBreach);
    expect(onlyTested.match(/class="lab-reserve-status"/gu)).toHaveLength(1);
    expect(onlyTested).not.toContain('class="lab-breach-link"');
  });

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

  it("advances replay across all six months in chronological order", () => {
    const months = run.tested.months.map(({ month }) => month);
    expect(months.map((month) => nextReplayMonth(months, month))).toEqual([
      2,
      3,
      4,
      5,
      6,
      null,
    ]);
  });
});
