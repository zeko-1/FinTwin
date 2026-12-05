import { createRequire } from "node:module";
import { NextIntlClientProvider } from "next-intl";
import type { ComponentProps, ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { createStore } from "zustand/vanilla";
import { DEMO_DISTRIBUTOR_SNAPSHOT } from "@/fixtures/saudi-distributor";
import ar from "@/messages/ar.json";
import en from "@/messages/en.json";
import { formatSar } from "@/modules/cash-engine/money";
import {
  openTwinManual,
  openTwinPurchaseAmount,
  TwinPanel,
} from "./twin-panel";
import { startTwinContext, type TwinState } from "./twin-flow";
import { newWorkspace } from "./workspace";

const require = createRequire(import.meta.url);
const { renderToStaticMarkup } = require("react-dom/server") as {
  renderToStaticMarkup: (node: ReactNode) => string;
};

const snapshot = DEMO_DISTRIBUTOR_SNAPSHOT;
type ClarificationReason = Extract<
  TwinState["outcome"],
  { kind: "clarification" }
>["reason"];

function exampleButtons(html: string) {
  const group = html.match(
    /<div\b[^>]*aria-labelledby="lab-twin-example-label"[^>]*>([\s\S]*?)<\/div>/u,
  )?.[1];
  return (
    group?.match(/<button\b[^>]*aria-controls="lab-twin-text"[^>]*>/gu) ?? []
  );
}

function voiceButton(html: string) {
  return html.match(
    /<button\b[^>]*class="[^"]*\blab-voice-button\b[^"]*"[^>]*>[\s\S]*?<\/button>/u,
  )?.[0];
}

function render(
  locale: "ar" | "en",
  notice?: ComponentProps<typeof TwinPanel>["notice"],
  outcome?: TwinState["outcome"] | ClarificationReason,
  busy = false,
  showExamples = !notice,
) {
  const messages = locale === "ar" ? ar : en;
  const workspace = newWorkspace(snapshot.id);
  const store = createStore(() => ({
    ...workspace,
    twin: {
      ...workspace.twin,
      outcome:
        typeof outcome === "string"
          ? {
              kind: "clarification" as const,
              reason: outcome,
              context: startTwinContext(snapshot, workspace.draft),
            }
          : (outcome ?? workspace.twin.outcome),
    },
  }));
  const html = renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={messages} timeZone="UTC">
      <TwinPanel
        locale={locale}
        snapshot={snapshot}
        store={store}
        busy={busy}
        money={(value) => formatSar(value, locale)}
        onConfirm={vi.fn()}
        onComparePurchase={vi.fn()}
        showExamples={showExamples}
        notice={notice}
      />
    </NextIntlClientProvider>,
  );
  return { html, copy: messages.lab.twin };
}

describe.each(["ar", "en"] as const)("Cash Twin consent (%s)", (locale) => {
  it("shows the disclosure and Manual before signed-in acceptance, without input or speech", () => {
    const accept = vi.fn(async () => true);
    const { html, copy } = render(locale, { accepted: false, accept });
    expect(html).toContain(copy.notice.request);
    expect(html).toContain(copy.notice.explanation);
    expect(html).toContain(copy.notice.optional);
    expect(html).toContain(copy.notice.accept);
    expect(html).toContain('href="#lab-form-heading"');
    expect(html).toContain('aria-controls="lab-manual"');
    expect(html).toContain(copy.manual);
    expect(html).not.toContain("<textarea");
    expect(html).not.toContain("lab-voice");
    expect(voiceButton(html)).toBeUndefined();
    expect(accept).not.toHaveBeenCalled();
  });

  it("keeps the existing Twin controls available after acceptance and in demo", () => {
    const accept = vi.fn(async () => true);
    for (const notice of [undefined, { accepted: true, accept }]) {
      const { html, copy } = render(locale, notice);
      expect(html).toContain('<textarea id="lab-twin-text"');
      expect(html).toContain(copy.reviewInput);
      expect(html).not.toContain(copy.notice.accept);
    }
    expect(accept).not.toHaveBeenCalled();
  });

  it("keeps Fin and Manual available without an inline speech notice", () => {
    const { html, copy } = render(locale);
    const microphone = html.indexOf('class="lab-voice-button"');
    const request = html.indexOf('<textarea id="lab-twin-text"');
    const examples = html.indexOf('id="lab-twin-example-label"');
    expect(microphone).toBeGreaterThan(-1);
    expect(request).toBeGreaterThan(microphone);
    expect(examples).toBeGreaterThan(request);
    expect(html).toMatch(/<textarea\b[^>]*\brows="4"/u);
    const requestField = html.match(
      /<textarea\b[^>]*\bid="lab-twin-text"[^>]*>/u,
    )?.[0];
    expect(requestField).toContain(`dir="${locale === "ar" ? "rtl" : "ltr"}"`);
    expect(requestField).toContain(
      `placeholder="${locale === "ar" ? "اكتب قرارك" : "Write your decision"}"`,
    );
    expect(html).not.toContain("lab-voice-hint");
    expect(html).toContain(`href="/${locale}/legal/privacy#voice-and-ai"`);
    expect(html).toContain(copy.voice.privacyLink);
    expect(html).toContain('href="#lab-form-heading"');
    expect(html).toContain('aria-controls="lab-manual"');
    expect(html).toContain(copy.manual);
  });

  it("renders Fin's localized voice CTA as a single non-submit button beside the command", () => {
    const { html } = render(locale, {
      accepted: true,
      accept: vi.fn(async () => true),
    });
    const button = voiceButton(html);
    expect(button).toBeDefined();
    expect(button).toContain('type="button"');
    expect(button).toContain('aria-controls="lab-twin-text"');
    expect(button).not.toContain("aria-describedby");
    const composer = html.indexOf('class="lab-voice-composer"');
    const fields = html.indexOf('class="lab-voice-fields"');
    expect(composer).toBeGreaterThanOrEqual(0);
    expect(fields).toBeGreaterThan(composer);
    expect(html.indexOf("<textarea")).toBeGreaterThan(fields);
    expect(button).toContain('data-voice-state="idle"');
    // SSR must not start a capture or claim microphone support before hydration.
    expect(button).toContain('disabled=""');
    const label = locale === "ar" ? "تكلم مع فين" : "Talk to Fin";
    expect(button).toContain(`<span class="lab-voice-label">${label}</span>`);
    expect(button).toMatch(
      /<span\b(?=[^>]*class="lab-voice-art-slot")(?=[^>]*aria-hidden="true")[^>]*><\/span>/u,
    );
    const contents = button?.match(
      /^<button\b[^>]*>([\s\S]*)<\/button>$/u,
    )?.[1];
    expect(contents).not.toMatch(/<(?:div|button|a|input|svg|canvas)\b/iu);
    const control = html.match(
      /<div class="lab-voice-control">\s*(<button\b[^>]*>[\s\S]*?<\/button>)\s*(<div\b(?=[^>]*class="lab-voice-art")(?=[^>]*aria-hidden="true")(?=[^>]*data-fin-ready="false")(?=[^>]*data-fin-phase="waiting")[^>]*><\/div>)/u,
    );
    expect(control?.[1]).toBe(button);
    expect(html).not.toMatch(/lab-voice-mascot|lab-voice-live|<canvas\b/u);
    expect(html.match(/\bclass="[^"]*\blab-voice-button\b/gu)).toHaveLength(1);
    expect(html.match(/role="status"/gu)).toHaveLength(1);
    expect(html).toContain(`href="/${locale}/legal/privacy#voice-and-ai"`);
    expect(html).toMatch(/<textarea\b[^>]*><\/textarea>/u);
    expect(html).toMatch(/<button\b[^>]*type="submit"/u);
  });

  it.each(["item", "range"] as const)(
    "targets the %s answer instead of editing the original command",
    (reason) => {
      const { html, copy } = render(
        locale,
        { accepted: true, accept: vi.fn(async () => true) },
        reason,
      );
      expect(voiceButton(html)).toContain('aria-controls="lab-twin-answer"');
      expect(html).toContain('id="lab-twin-answer"');
      expect(html).toMatch(/<textarea\b[^>]*\breadonly=""/iu);
      expect(html).toContain(copy.questions[reason]);
      expect(html).toContain(copy.sendAnswer);
      expect(html).not.toContain('aria-controls="lab-manual-purchase"');
    },
  );

  it("leaves new amounts to the manual input without any way to send a clarification", () => {
    const { html, copy } = render(
      locale,
      { accepted: true, accept: vi.fn(async () => true) },
      "amount",
    );
    expect(html).toContain(copy.amountManual.title);
    expect(html).toContain(copy.amountManual.description);
    expect(html).toContain(copy.amountManual.openPurchase);
    expect(html).toContain(copy.amountManual.comparePurchase);
    expect(html).toMatch(
      /<button\b[^>]*type="button"[^>]*aria-controls="lab-manual-purchase"/u,
    );
    expect(html).toContain('<textarea id="lab-twin-text"');
    expect(html).not.toMatch(/<textarea\b[^>]*\b(?:readonly|disabled)=""/iu);
    expect(html).not.toContain("lab-twin-answer");
    expect(html).not.toMatch(/<button\b[^>]*type="submit"/u);
    expect(voiceButton(html)).toContain('aria-controls="lab-twin-text"');
    expect(voiceButton(html)).toContain('disabled=""');
    expect(html).toContain(copy.voice.paused);
    expect(html).toContain('href="#lab-form-heading"');
  });

  it("keeps the mascot disabled while a comparison is running", () => {
    const { html, copy } = render(
      locale,
      { accepted: true, accept: vi.fn(async () => true) },
      undefined,
      true,
    );
    expect(voiceButton(html)).toContain('disabled=""');
    expect(html).toContain(copy.voice.paused);
  });

  it("offers three non-submit buttons in the demo without prefilling the request", () => {
    const { html, copy } = render(locale);
    expect(html).toContain(copy.examples.title);
    for (const example of Object.values(copy.examples)) {
      if (typeof example !== "string") expect(html).toContain(example.label);
    }
    const buttons = exampleButtons(html);
    expect(buttons).toHaveLength(3);
    expect(buttons.every((button) => button.includes('type="button"'))).toBe(
      true,
    );
    expect(html).toMatch(/<textarea\b[^>]*><\/textarea>/u);
  });

  it("leaves examples out of signed-in workspaces", () => {
    const { html, copy } = render(locale, {
      accepted: true,
      accept: vi.fn(async () => true),
    });
    expect(html).not.toContain(copy.examples.title);
    expect(exampleButtons(html)).toHaveLength(0);
  });

  it("shows the signed-in demo examples only after AI notice acceptance", () => {
    const accept = vi.fn(async () => true);
    const pending = render(
      locale,
      { accepted: false, accept },
      undefined,
      false,
      true,
    );
    const accepted = render(
      locale,
      { accepted: true, accept },
      undefined,
      false,
      true,
    );
    expect(exampleButtons(pending.html)).toHaveLength(0);
    expect(exampleButtons(accepted.html)).toHaveLength(3);
    expect(accepted.html).toMatch(/<textarea\b[^>]*><\/textarea>/u);
    expect(accept).not.toHaveBeenCalled();
  });

  it("disables choosing another demo example while the Twin is processing", () => {
    const { html } = render(locale, undefined, { kind: "loading" });
    const buttons = exampleButtons(html);
    expect(buttons).toHaveLength(3);
    expect(buttons.every((button) => button.includes("disabled"))).toBe(true);
  });

  it.each(["quota", "auth_required", "notice_required"] as const)(
    "explains %s and keeps the Manual link",
    (code) => {
      const { html, copy } = render(
        locale,
        { accepted: true, accept: vi.fn(async () => true) },
        { kind: "error", code },
      );
      expect(html).toContain('role="alert"');
      expect(html).toContain(copy.errors[code]);
      expect(html).toContain('href="#lab-form-heading"');
    },
  );
});

describe("manual disclosure shortcuts", () => {
  it("opens the form from the Manual link before focusing its summary", () => {
    const manual = { open: false };
    const focus = vi.fn(() => expect(manual.open).toBe(true));
    const getElementById = vi.fn(() => ({ focus }));
    const querySelector = vi.fn(() => manual);
    vi.stubGlobal("document", { querySelector, getElementById });
    try {
      openTwinManual();
      expect(querySelector).toHaveBeenCalledWith("details#lab-manual");
      expect(getElementById).toHaveBeenCalledWith("lab-form-heading");
      expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  const targets = [
    "[data-lab-purchase-amount]:enabled",
    "[data-lab-add-purchase]:enabled",
    "summary",
  ];
  it.each(targets)(
    "opens the form and purchase section and focuses %s before scrolling",
    (selector) => {
      const panel = {
        open: false,
        querySelector: vi.fn((query: string) =>
          query === selector ? field : null,
        ),
      };
      const manual = {
        open: false,
        querySelector: vi.fn(() => {
          expect(manual.open).toBe(true);
          return panel;
        }),
      };
      const field = {
        focus: vi.fn(() => expect(manual.open && panel.open).toBe(true)),
        scrollIntoView: vi.fn(),
      };
      const querySelector = vi.fn(() => manual);
      vi.stubGlobal("document", { querySelector });
      try {
        openTwinPurchaseAmount();
        expect(querySelector).toHaveBeenCalledWith("details#lab-manual");
        expect(manual.querySelector).toHaveBeenCalledWith(
          "details#lab-manual-purchase",
        );
        expect(panel.querySelector.mock.calls).toEqual(
          targets
            .slice(0, targets.indexOf(selector) + 1)
            .map((target) => [target]),
        );
        expect(field.focus).toHaveBeenCalledWith({ preventScroll: true });
        expect(field.scrollIntoView).toHaveBeenCalledWith({ block: "nearest" });
        expect(field.focus.mock.invocationCallOrder[0]).toBeLessThan(
          field.scrollIntoView.mock.invocationCallOrder[0],
        );
      } finally {
        vi.unstubAllGlobals();
      }
    },
  );

  it("focuses the Manual heading if its purchase section is absent", () => {
    const focus = vi.fn();
    const getElementById = vi.fn(() => ({ focus }));
    vi.stubGlobal("document", { querySelector: () => null, getElementById });
    try {
      openTwinPurchaseAmount();
      expect(getElementById).toHaveBeenCalledWith("lab-form-heading");
      expect(focus).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
