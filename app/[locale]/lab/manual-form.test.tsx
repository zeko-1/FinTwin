import { createRequire } from "node:module";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { DEMO_DISTRIBUTOR_SNAPSHOT as snapshot } from "@/fixtures/saudi-distributor";
import ar from "@/messages/ar.json";
import en from "@/messages/en.json";
import {
  availableReceipt,
  blankDraft,
  sampleDraft,
  type DraftErrors,
  type LabDraft,
} from "./draft";
import { ManualForm, openManualPanel, revealManualErrors } from "./manual-form";

const require = createRequire(import.meta.url);
const { renderToStaticMarkup } = require("react-dom/server") as {
  renderToStaticMarkup: (node: ReactNode) => string;
};

function render(
  locale: "en" | "ar",
  draft: LabDraft,
  errors: DraftErrors = {},
  sourceSnapshot = snapshot,
) {
  return renderToStaticMarkup(
    <NextIntlClientProvider
      locale={locale}
      timeZone="UTC"
      messages={locale === "ar" ? ar : en}
    >
      <ManualForm
        {...{ locale, draft, errors }}
        snapshot={sourceSnapshot}
        busy={false}
        confirmed={false}
        onEdit={vi.fn()}
        onConfirm={vi.fn()}
        onRun={vi.fn()}
      />
    </NextIntlClientProvider>,
  );
}

describe("Cash Lab manual input categories", () => {
  it.each(["en", "ar"] as const)(
    "starts each native input disclosure closed and labeled in %s",
    (locale) => {
      const html = render(locale, blankDraft());
      const messages = locale === "ar" ? ar : en;
      const [outer, ...details] = html.match(/<details\b[^>]*>/g) ?? [];
      expect(outer).toContain('id="lab-manual"');
      expect(outer).not.toMatch(/\bopen\b/);
      expect(html).toContain(
        `id="lab-manual"><summary id="lab-form-heading"><span>${messages.lab.form.title}</span>`,
      );
      expect(html.match(/<form\b/gu)).toHaveLength(1);
      expect(html.indexOf("<form")).toBeGreaterThan(
        html.indexOf('id="lab-manual"'),
      );
      const categories = [
        ["receipt", messages.lab.form.receipt],
        ["hiring", messages.lab.form.hiring],
        ["purchase", messages.lab.form.purchase],
        ["locks", messages.lab.form.locks],
      ];
      expect(details).toHaveLength(categories.length);
      for (const [index, [id, title]] of categories.entries()) {
        expect(details[index]).toContain(`id="lab-manual-${id}"`);
        expect(details[index]).not.toMatch(/\bopen\b/);
        expect(html).toContain(`id="lab-manual-${id}-title">${title}</span>`);
        expect(html).toContain(`aria-labelledby="lab-manual-${id}-title"`);
      }
      expect(html).toContain(messages.lab.form.loadSample);
      expect(html).toContain(messages.lab.form.confirm);
      expect(html).toMatch(/<button\b[^>]*type="submit"[^>]*disabled=""/u);
      expect(html).toContain(messages.lab.form.run);
    },
  );

  it("shows the draft date, hiring count, purchase month and lock summary before expansion", () => {
    const receipt = snapshot.transactions.find((row) =>
      availableReceipt(row, snapshot.asOfDate),
    );
    if (!receipt) throw new Error("The demo fixture needs a movable receipt");
    const draft = {
      ...sampleDraft(snapshot),
      receiptId: receipt.id,
      receiptDate: "2026-04-28",
    };
    const html = render("en", draft);
    expect(html).toMatch(/lab-category-brief[^<]*2026-04-28/);
    expect(html).toContain(`${draft.hires.length} hiring items`);
    expect(html).toContain(`<bdi>${draft.purchase?.label}</bdi>`);
    expect(html).toContain(`Month ${draft.purchase?.month}`);
    expect(html).toMatch(/lab-category-brief[^<]*[0-9]+ locked items?/);
  });

  it.each(["en", "ar"] as const)(
    "only offers projected one-time receipts or ongoing schedules and explains an invalid date in %s",
    (locale) => {
      const fixture = snapshot.transactions[0];
      const sourceSnapshot = {
        ...snapshot,
        transactions: [
          { ...fixture, id: "booked-invoice", expectedDate: snapshot.asOfDate },
          {
            ...fixture,
            id: "monthly-invoice",
            expectedDate: snapshot.asOfDate,
            recurrence: "monthly" as const,
          },
          fixture,
        ],
      };
      const html = render(
        locale,
        {
          ...blankDraft(),
          receiptId: fixture.id,
          receiptDate: snapshot.asOfDate,
        },
        { date: "receiptDateAfterOpeningBalance" },
        sourceSnapshot,
      );
      expect(html).not.toContain('value="booked-invoice"');
      expect(html).toContain('value="monthly-invoice"');
      expect(html).toContain(`value="${fixture.id}"`);
      expect(html).toContain(
        (locale === "ar" ? ar : en).lab.errors.receiptDateAfterOpeningBalance,
      );
      expect(html).toContain('aria-invalid="true"');
    },
  );

  it("offers one local purchase amount target or the add purchase button", () => {
    const empty = render("ar", blankDraft());
    expect(empty).toContain('data-lab-add-purchase=""');
    expect(empty).not.toContain("data-lab-purchase-amount");

    const filled = render("ar", sampleDraft(snapshot));
    expect(filled.match(/data-lab-purchase-amount=""/gu)).toHaveLength(1);
    expect(filled).not.toContain("data-lab-add-purchase");
  });

  it("opens the full form and receipt category for a receipt shortcut", () => {
    const receipt = { open: false };
    const manual = {
      open: false,
      querySelector: vi.fn(() => {
        expect(manual.open).toBe(true);
        return receipt;
      }),
    };
    const querySelector = vi.fn(() => manual);
    vi.stubGlobal("document", { querySelector });
    try {
      expect(openManualPanel("receipt")).toBe(receipt);
      expect(querySelector).toHaveBeenCalledWith("details#lab-manual");
      expect(manual.querySelector).toHaveBeenCalledWith(
        "details#lab-manual-receipt",
      );
      expect(receipt.open).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("opens the form and all invalid categories before focusing the first error and can reopen them on retry", () => {
    const manual = { open: false };
    const receipt = { open: false };
    const purchase = { open: false };
    const focus = vi.fn(() => {
      expect(manual.open && receipt.open && purchase.open).toBe(true);
    });
    const fields = [
      { closest: () => receipt, focus },
      { closest: () => purchase, focus: vi.fn() },
    ];
    const form = {
      closest: () => manual,
      querySelectorAll: () =>
        Object.assign(fields, { item: (index: number) => fields[index] }),
    } as unknown as HTMLFormElement;
    revealManualErrors(form);
    manual.open = false;
    receipt.open = false;
    revealManualErrors(form);
    expect(focus).toHaveBeenCalledTimes(2);
    expect(fields[1].focus).not.toHaveBeenCalled();
  });
});
