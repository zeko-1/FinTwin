import { createRequire } from "node:module";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import {
  DEMO_DISTRIBUTOR_SNAPSHOT,
  DEMO_GROWTH_OVERRIDES,
} from "@/fixtures/saudi-distributor";
import ar from "@/messages/ar.json";
import en from "@/messages/en.json";
import { runScenario } from "@/modules/cash-engine";
import { formatSar } from "@/modules/cash-engine/money";
import { NextStepCard } from "@/modules/cash-lab/next-step-card";
import { LabResultSummary } from "./result-summary";

const { renderToStaticMarkup } = createRequire(import.meta.url)(
  "react-dom/server",
) as { renderToStaticMarkup: (node: ReactNode) => string };

const snapshot = DEMO_DISTRIBUTOR_SNAPSHOT;
const run = runScenario(
  snapshot,
  {
    id: "summary-scenario",
    companyId: snapshot.companyId,
    snapshotId: snapshot.id,
    name: "Cash Lab fixture",
    overrides: DEMO_GROWTH_OVERRIDES,
    createdAt: snapshot.createdAt,
  },
  { id: "summary-run", ranAt: snapshot.createdAt, confirmedByUser: true },
);

describe.each(["ar", "en"] as const)("compact Lab result (%s)", (locale) => {
  const messages = locale === "ar" ? ar : en;
  const money = (halalas: number) => formatSar(halalas, locale);
  const render = (child: ReactNode) =>
    renderToStaticMarkup(
      <NextIntlClientProvider {...{ locale, messages }} timeZone="UTC">
        {child}
      </NextIntlClientProvider>,
    );

  it("puts the actual recommendation and report preview in two closed disclosures", () => {
    const html = render(
      <LabResultSummary
        {...{ run, locale, money }}
        signedIn={false}
        allowRemoteExplanation
      />,
    );
    const summaries = Array.from(
      html.matchAll(
        /<details class="lab-card lab-summary-card"([^>]*)><summary class="lab-summary-toggle">([\s\S]*?)<\/summary>/gu,
      ),
      ([, attributes, summary]) => ({ attributes, summary }),
    );
    expect(summaries).toHaveLength(2);
    expect(
      summaries.every(({ attributes }) => !attributes.includes("open")),
    ).toBe(true);
    expect(summaries[0].summary).toContain(messages.lab.next.title);
    expect(summaries[0].summary).toContain(
      messages.decision.defer.headline.replace("{purchaseMonth}", "3"),
    );
    expect(summaries[1].summary).toContain(messages.report.title);
    expect(summaries[1].summary).toContain(messages.report.summary);
    for (const detail of [
      messages.lab.next.tradeOff,
      messages.lab.next.verify,
      messages.lab.next.rerun,
      messages.lab.next.assumptions,
      messages.lab.explain.title,
      money(5_800_000),
      money(10_800_000),
      messages.report.download,
    ]) {
      expect(summaries.every(({ summary }) => !summary.includes(detail))).toBe(
        true,
      );
      expect(html).toContain(detail);
    }
    expect(html).not.toContain(messages.report.saveToDownload);
    expect(html).not.toContain(messages.decisions.save);
  });

  it("keeps the signed-in download gated to Saved Decisions", () => {
    const html = render(
      <LabResultSummary
        {...{ run, locale, money }}
        signedIn
        allowRemoteExplanation={false}
      />,
    );
    expect(html).toContain(messages.report.saveToDownload);
    expect(html).not.toContain(messages.report.download);
    expect(html).toContain(money(10_800_000));
  });

  it("leaves the full next-step card used in Saved Decisions expanded", () => {
    const html = render(<NextStepCard {...{ run, money }} />);
    expect(html).toContain(
      '<section class="lab-card lab-next" aria-labelledby="lab-next-heading">',
    );
    expect(html).toContain('<h2 id="lab-next-heading">');
    expect(html).not.toContain("lab-summary-toggle");
    expect(html).toContain(messages.lab.next.tradeOff);
  });
});
