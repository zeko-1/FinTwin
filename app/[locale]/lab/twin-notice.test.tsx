import { createRequire } from "node:module";
import { NextIntlClientProvider } from "next-intl";
import type { ComponentProps, ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { createStore } from "zustand/vanilla";
import { DEMO_DISTRIBUTOR_SNAPSHOT } from "@/fixtures/saudi-distributor";
import ar from "@/messages/ar.json";
import en from "@/messages/en.json";
import { formatSar } from "@/modules/cash-engine/money";
import { TwinPanel } from "./twin-panel";
import type { TwinState } from "./twin-flow";
import { newWorkspace } from "./workspace";

const require = createRequire(import.meta.url);
const { renderToStaticMarkup } = require("react-dom/server") as {
  renderToStaticMarkup: (node: ReactNode) => string;
};

const snapshot = DEMO_DISTRIBUTOR_SNAPSHOT;

function exampleButtons(html: string) {
  const group = html.match(
    /<div\b[^>]*aria-labelledby="lab-twin-example-label"[^>]*>([\s\S]*?)<\/div>/u,
  )?.[1];
  return (
    group?.match(/<button\b[^>]*aria-controls="lab-twin-text"[^>]*>/gu) ?? []
  );
}

function render(
  locale: "ar" | "en",
  notice?: ComponentProps<typeof TwinPanel>["notice"],
  outcome: TwinState["outcome"] = { kind: "idle" },
) {
  const messages = locale === "ar" ? ar : en;
  const workspace = newWorkspace(snapshot.id);
  const store = createStore(() => ({
    ...workspace,
    twin: { ...workspace.twin, outcome },
  }));
  const html = renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={messages} timeZone="UTC">
      <TwinPanel
        locale={locale}
        snapshot={snapshot}
        store={store}
        busy={false}
        money={(value) => formatSar(value, locale)}
        onConfirm={vi.fn()}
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
    expect(html).toContain(copy.manual);
    expect(html).not.toContain("<textarea");
    expect(html).not.toContain("lab-voice");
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
