import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import ar from "../messages/ar.json";
import en from "../messages/en.json";
import { directionFor, formats, routing } from "./locales";
import { contentSecurityPolicy, securityHeaders } from "./security";

describe("locale foundation", () => {
  it("defaults to Arabic and defines the proper direction for each locale", () => {
    expect(routing.defaultLocale).toBe("ar");
    expect(routing.locales.map(directionFor)).toEqual(["rtl", "ltr"]);
    expect(Object.keys(ar.home).sort()).toEqual(Object.keys(en.home).sort());
  });

  it.each([
    { locale: "ar", messages: ar },
    { locale: "en", messages: en },
  ])("renders Latin digits in $locale", ({ locale, messages }) => {
    const t = createTranslator({
      locale,
      messages,
      formats,
      namespace: "home",
    });
    const rendered = t("digits", { sample: 123456 });

    expect(rendered).toContain("123456");
    expect(rendered).not.toMatch(/[٠-٩۰-۹]/u);
  });
});

describe("security headers", () => {
  it("keeps production scripts nonce-bound and local", () => {
    const policy = contentSecurityPolicy("page-nonce", false);
    expect(policy).toContain("script-src 'self' 'nonce-page-nonce';");
    expect(policy).toContain("font-src 'self';");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).not.toContain("'unsafe-eval'");
  });

  it("adds HSTS in production only", () => {
    expect(
      securityHeaders(true).some(
        ({ key }) => key === "Strict-Transport-Security",
      ),
    ).toBe(true);
    expect(
      securityHeaders(false).some(
        ({ key }) => key === "Strict-Transport-Security",
      ),
    ).toBe(false);
  });
});
