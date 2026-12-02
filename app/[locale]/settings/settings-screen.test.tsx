import { createRequire } from "node:module";
import { NextIntlClientProvider } from "next-intl";
import type { ComponentProps, ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import type { AppLocale } from "@/app/locales";
import ar from "@/messages/ar.json";
import en from "@/messages/en.json";
import { downloadCompanyJson } from "./company-download";
import { SettingsScreen } from "./settings-screen";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const require = createRequire(import.meta.url);
const { renderToStaticMarkup } = require("react-dom/server") as {
  renderToStaticMarkup: (node: ReactNode) => string;
};

function renderSettings(
  locale: AppLocale,
  company: ComponentProps<typeof SettingsScreen>["company"],
  status?: ComponentProps<typeof SettingsScreen>["status"],
) {
  const messages = locale === "ar" ? ar : en;
  const exportCompanyAction = vi.fn(
    async () => ({ ok: true, json: "{}" }) as const,
  );
  const deleteCompanyAction = vi.fn(async () => ({ ok: true }) as const);
  const html = renderToStaticMarkup(
    <NextIntlClientProvider
      locale={locale}
      messages={{ settings: messages.settings }}
      timeZone="UTC"
    >
      <SettingsScreen
        locale={locale}
        company={company}
        status={status}
        exportCompanyAction={exportCompanyAction}
        deleteCompanyAction={deleteCompanyAction}
      />
    </NextIntlClientProvider>,
  );
  expect(exportCompanyAction).not.toHaveBeenCalled();
  expect(deleteCompanyAction).not.toHaveBeenCalled();
  return { html, copy: messages.settings };
}

describe.each(["ar", "en"] as const)("Settings (%s)", (locale) => {
  it("shows export, exact-name company confirmation and a separate account POST to owners", () => {
    const name = "شركة اختبار";
    const { html, copy } = renderSettings(locale, { name, role: "owner" });
    expect(html).toContain(copy.exportButton);
    expect(html).toContain(copy.companyConfirmation);
    expect(html).toContain(`<bdi>${name}</bdi>`);
    expect(html).toMatch(
      /<input(?=[^>]*name="confirmation")(?=[^>]*required)/u,
    );
    expect(html).toMatch(
      /<form(?=[^>]*method="post")(?=[^>]*action="\/api\/account\/delete")/u,
    );
    expect(html).toMatch(
      /<input(?=[^>]*type="checkbox")(?=[^>]*name="confirmed")(?=[^>]*value="yes")(?=[^>]*required)/u,
    );
    expect(html).toContain(`name="locale" value="${locale}"`);
    expect(html).toContain(copy.accountOwnerHint);
    expect(html).toContain(`href="/${locale}/legal/privacy"`);
    expect(html).toContain(`href="/${locale}/legal/terms"`);
  });

  it.each(["viewer", "editor"] as const)(
    "keeps export and account controls but no company removal for the %s",
    (role) => {
      const { html, copy } = renderSettings(locale, {
        name: "Test Company",
        role,
      });
      expect(html).toContain(copy.exportButton);
      expect(html).toContain(copy.accountConfirm);
      expect(html).not.toContain('name="confirmation"');
    },
  );

  it("still offers account deletion and explains transfer-required when no company is shown", () => {
    const { html, copy } = renderSettings(locale, null, "transfer-required");
    expect(html).toContain(copy.noCompany);
    expect(html).toContain(copy.accountStatus.transferRequired);
    expect(html).toContain(copy.accountConfirm);
    expect(html).not.toContain(copy.exportButton);
  });
});

it("downloads the original JSON bytes under a safe filename and releases the object URL", async () => {
  vi.useFakeTimers();
  const url = "blob:fintwin-test";
  const create = vi.spyOn(URL, "createObjectURL").mockReturnValue(url);
  const release = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  const link = { href: "", download: "", click: vi.fn(), remove: vi.fn() };
  const append = vi.fn();
  vi.stubGlobal("document", {
    createElement: vi.fn(() => link),
    body: { append },
  });
  try {
    const json = JSON.stringify({
      companyId: "شركة اختبار",
      snapshots: [],
      scenarios: [],
      runs: [],
    });
    downloadCompanyJson(json);
    expect(link.href).toBe(url);
    expect(link.download).toBe("fintwin-company-data.json");
    expect(append).toHaveBeenCalledWith(link);
    expect(link.click).toHaveBeenCalledOnce();
    expect(link.remove).toHaveBeenCalledOnce();
    const [blob] = create.mock.calls[0];
    if (!(blob instanceof Blob)) throw new Error("Expected a download Blob");
    expect(blob.type).toBe("application/json");
    expect(await blob.text()).toBe(json);
    expect(release).not.toHaveBeenCalled();
    await vi.runAllTimersAsync();
    expect(release).toHaveBeenCalledWith(url);
  } finally {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
  }
});
