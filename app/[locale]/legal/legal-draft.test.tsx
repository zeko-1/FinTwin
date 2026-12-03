import { createRequire } from "node:module";
import { createTranslator } from "next-intl";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import type { AppLocale } from "@/app/locales";
import ar from "@/messages/ar.json";
import en from "@/messages/en.json";
import { LegalDraft, legalMetadata } from "./legal-draft";

vi.mock("next-intl/server", () => ({
  setRequestLocale: vi.fn(),
  async getTranslations({ locale }: { locale: AppLocale }) {
    return createTranslator({
      locale,
      messages: locale === "ar" ? ar : en,
      namespace: "legal",
    });
  },
}));

const require = createRequire(import.meta.url);
const { renderToStaticMarkup } = require("react-dom/server") as {
  renderToStaticMarkup: (node: ReactNode) => string;
};

describe.each(["ar", "en"] as const)("Legal drafts (%s)", (locale) => {
  const copy = (locale === "ar" ? ar : en).legal;
  const props = { params: Promise.resolve({ locale }) };

  it.each(["privacy", "terms"] as const)(
    "marks the %s page as a draft for legal review",
    async (document) => {
      const html = renderToStaticMarkup(
        await LegalDraft({ ...props, document }),
      );
      const other = document === "privacy" ? "terms" : "privacy";
      expect(html).toContain(copy.draft);
      expect(html).toContain(copy.intro);
      expect(html).toContain(copy[document].title);
      expect(html).toContain(`href="/${locale}/legal/${other}"`);
      expect(html).toContain(`href="/${locale}/login"`);
      const metadata = await legalMetadata(props, document);
      expect(metadata.title).toBe(copy[document].title);
    },
  );

  it("shows data rights, retention, and the linked disclosures for speech and Gemini", async () => {
    const html = renderToStaticMarkup(
      await LegalDraft({ ...props, document: "privacy" }),
    );
    expect(html).toContain('id="voice-and-ai"');
    expect(html).toContain(copy.privacy.speechBody);
    expect(html).toContain(copy.privacy.aiBody);
    expect(html).toContain(copy.privacy.controlsBody);
    expect(html).toContain(copy.privacy.retentionBody);
    expect(html).toContain(copy.privacy.backupBody);
  });
});
