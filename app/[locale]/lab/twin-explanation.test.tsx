import { createRequire } from "node:module";
import type { ReactNode } from "react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import {
  DEMO_DELAYED_RECEIPT_ID,
  DEMO_DISTRIBUTOR_SNAPSHOT,
  DEMO_GROWTH_OVERRIDES,
} from "@/fixtures/saudi-distributor";
import ar from "@/messages/ar.json";
import en from "@/messages/en.json";
import { runScenario } from "@/modules/cash-engine";
import { formatSar } from "@/modules/cash-engine/money";
import {
  explanationOptions,
  inputFromRun,
  isGroundedExplanation,
  renderExplanation,
} from "@/modules/twin/explanation";
import { TwinExplanation } from "@/modules/twin/explanation-panel";

const require = createRequire(import.meta.url);
const { renderToStaticMarkup } = require("react-dom/server") as {
  renderToStaticMarkup: (node: ReactNode) => string;
};

const originalSnapshot = DEMO_DISTRIBUTOR_SNAPSHOT;
const snapshotWithLaterReceipt = {
  ...originalSnapshot,
  id: "demo-later-explanation",
  transactions: originalSnapshot.transactions.map((row) =>
    row.id === DEMO_DELAYED_RECEIPT_ID
      ? { ...row, expectedDate: "2025-07-20" }
      : row,
  ),
};

function simulate(snapshot = originalSnapshot, confirmedByUser = true) {
  return runScenario(
    snapshot,
    {
      id: "scenario-t12",
      companyId: snapshot.companyId,
      snapshotId: snapshot.id,
      name: "Explanation fixture",
      overrides: DEMO_GROWTH_OVERRIDES,
      createdAt: snapshot.createdAt,
    },
    { id: snapshot.id + ":run", ranAt: snapshot.createdAt, confirmedByUser },
  );
}

describe("Twin explanation from an immutable run", () => {
  it.each(["ar", "en"] as const)(
    "formats the golden number and recommended month in %s directly from the run",
    (locale) => {
      const run = simulate();
      const input = inputFromRun(run, locale);
      if (!input) throw new Error("missing fixture facts");
      const copy = (locale === "ar" ? ar : en).lab.explain;
      const options = explanationOptions(input, (key) => copy[key]);
      expect(
        options.choices.every((choice) =>
          isGroundedExplanation(choice, input, options.choices),
        ),
      ).toBe(true);
      const result = renderExplanation(
        options.fallback,
        input.explanationFacts,
        (value) => formatSar(value, locale),
      ).replace(/\p{Bidi_Control}/gu, "");
      expect(result).toContain("108,000");
      expect(result).toContain(
        locale === "ar"
          ? "تأجيل الشراء إلى الشهر 3"
          : "postpone the purchase to month 3",
      );
      expect(result).not.toContain("[recommendedMinHalalas]");
    },
  );

  it("does not carry extra values or unapproved assumptions into the explanation request", () => {
    const run = simulate(originalSnapshot, false);
    const input = inputFromRun(run, "en");
    expect(input?.approvedAssumptions).toEqual([]);
    expect(input?.explanationFacts).not.toHaveProperty("receiptId");
    expect(input?.explanationFacts).not.toHaveProperty("receiptAmountHalalas");
    expect(input?.explanationFacts).not.toHaveProperty(
      "option2.minBalanceHalalas",
    );
    expect(inputFromRun({ ...run, explanationFacts: {} }, "ar")).toBeNull();
  });

  it("keeps the historical explanation after newer data changes the recommendation", () => {
    const before = simulate();
    const after = simulate(snapshotWithLaterReceipt);
    const old = inputFromRun(before, "en");
    const latest = inputFromRun(after, "en");
    expect(old?.explanationFacts).toMatchObject({
      purchaseMonth: 3,
      recommendedMinHalalas: 10_800_000,
    });
    expect(latest?.explanationFacts).toMatchObject({
      purchaseMonth: 4,
      recommendedMinHalalas: 10_700_000,
    });
  });

  it.each([true, false])(
    "renders the localized fallback without fetching on initial render (remote allowed: %s)",
    (allowRemote) => {
      const fetchSpy = vi.spyOn(globalThis, "fetch");
      try {
        for (const locale of ["ar", "en"] as const) {
          const messages = locale === "ar" ? ar : en;
          const html = renderToStaticMarkup(
            <NextIntlClientProvider
              locale={locale}
              messages={messages}
              timeZone="UTC"
            >
              <TwinExplanation
                run={simulate()}
                locale={locale}
                money={(value) => formatSar(value, locale)}
                allowRemote={allowRemote}
              />
            </NextIntlClientProvider>,
          );
          expect(html).toContain(
            "<summary>" + messages.lab.explain.title + "</summary>",
          );
          expect(html).toContain("108,000");
        }
        expect(fetchSpy).not.toHaveBeenCalled();
      } finally {
        fetchSpy.mockRestore();
      }
    },
  );
});
