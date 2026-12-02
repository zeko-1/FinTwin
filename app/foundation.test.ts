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
    expect(policy).toContain("connect-src 'self';");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).not.toContain("'unsafe-eval'");
  });

  it.each([
    "https://project.supabase.co",
    "https://project.supabase.co/",
    "https://db.example.test:8443",
  ])(
    "adds %s as a single connection origin without widening other directives",
    (url) => {
      const baseline = contentSecurityPolicy("page-nonce", false);
      const origin = new URL(url).origin;
      expect(contentSecurityPolicy("page-nonce", false, url)).toBe(
        baseline.replace(
          "connect-src 'self';",
          `connect-src 'self' ${origin};`,
        ),
      );
    },
  );

  it.each([
    "",
    "https://*.supabase.co",
    "https://project.supabase.co; script-src *",
    "https://project.supabase.co\n*",
    " https://project.supabase.co",
    "https://project.supabase.co/api",
    "https://project.supabase.co/?query=1",
    "https://project.supabase.co/#fragment",
    "https://name:dummy@project.supabase.co",
    "https://project%2esupabase.co",
    "https://project.supabase.co\\",
    "https://project..supabase.co",
    "https://project.supabase.co:invalid",
    "http://project.supabase.co",
    "wss://project.supabase.co",
    "//project.supabase.co",
    "data:text/plain,hello",
    "http://127.1:54321",
  ])("ignores a non-origin or unsafe Supabase setting %j", (url) => {
    for (const development of [false, true]) {
      expect(contentSecurityPolicy("page-nonce", development, url)).toBe(
        contentSecurityPolicy("page-nonce", development),
      );
    }
  });

  it.each(["localhost", "127.0.0.1", "[::1]"])(
    "permits local HTTP at %s only in development",
    (host) => {
      const url = `http://${host}:54321`;
      expect(contentSecurityPolicy("page-nonce", true, url)).toBe(
        contentSecurityPolicy("page-nonce", true).replace(
          "connect-src 'self';",
          `connect-src 'self' ${url};`,
        ),
      );
      expect(contentSecurityPolicy("page-nonce", false, url)).toBe(
        contentSecurityPolicy("page-nonce", false),
      );
    },
  );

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
