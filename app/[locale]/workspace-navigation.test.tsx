import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { parse } from "postcss";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import ar from "@/messages/ar.json";
import en from "@/messages/en.json";
import { AppearanceControls } from "./appearance-controls";
import { WorkspaceNavigation } from "./workspace-navigation";

const require = createRequire(import.meta.url);
const { renderToStaticMarkup } = require("react-dom/server") as {
  renderToStaticMarkup: (node: ReactNode) => string;
};

it("keeps one dock fixed across workspace routes and clears the safe area", () => {
  const css = parse(
    readFileSync(new URL("../globals.css", import.meta.url), "utf8"),
  );
  const positions: Array<{ position: string; bottom: string | undefined }> = [];
  css.walkRules(".ft-workspace-nav", (rule) => {
    const properties = new Map<string, string>();
    rule.walkDecls((declaration) => {
      properties.set(declaration.prop, declaration.value);
    });
    const position = properties.get("position");
    if (position)
      positions.push({ position, bottom: properties.get("inset-block-end") });
  });
  expect(positions).toEqual([
    {
      position: "fixed",
      bottom: expect.stringContaining("safe-area-inset-bottom"),
    },
  ]);
});

describe.each(["ar", "en"] as const)("Liquid Glass shell (%s)", (locale) => {
  const copy = locale === "ar" ? ar : en;
  const labels = {
    dashboard: copy.data.navigation.dashboard,
    lab: copy.data.navigation.lab,
    decisions: copy.data.navigation.decisions,
    data: copy.data.title,
  };

  it.each([false, true])(
    "retains the actual workspace routes with signedIn=%s",
    (signedIn) => {
      const html = renderToStaticMarkup(
        <WorkspaceNavigation
          locale={locale}
          current="lab"
          label={copy.data.navigation.title}
          labels={labels}
          accountLabel={signedIn ? copy.onboarding.openAccount : undefined}
        />,
      );
      expect(html).toContain(`aria-label="${copy.data.navigation.title}"`);
      expect(html.match(/aria-current="page"/gu)).toHaveLength(1);
      const links = html.match(/<a\b[^>]*>[\s\S]*?<\/a>/gu) ?? [];
      expect(links).toHaveLength(signedIn ? 5 : 4);
      for (const page of ["dashboard", "lab", "decisions", "data"] as const) {
        const link = links.find((value) =>
          value.includes(`href="/${locale}/${page}"`),
        );
        expect(link).toContain(`<span>${labels[page]}</span>`);
        expect(link?.includes('aria-current="page"')).toBe(page === "lab");
      }
      expect(links.some((link) => link.includes(`href="/${locale}"`))).toBe(
        false,
      );
      if (signedIn) expect(links[4]).toContain(`href="/${locale}/login"`);
    },
  );

  it("uses the same routes and pending selection for the icon-only rail", () => {
    const html = renderToStaticMarkup(
      <WorkspaceNavigation
        locale={locale}
        current="data"
        active="lab"
        label={copy.data.navigation.title}
        labels={labels}
        vertical
      />,
    );
    expect(html).toContain("ft-workspace-nav--vertical");
    expect(html).toContain(
      locale === "ar"
        ? 'aria-label="التنقل الجانبي"'
        : 'aria-label="Side navigation"',
    );
    const anchors = html.match(/<a\b[^>]*>/gu) ?? [];
    expect(
      anchors.find((tag) => tag.includes(`href="/${locale}/data"`)),
    ).toContain('aria-current="page"');
    expect(
      anchors.find((tag) => tag.includes(`href="/${locale}/lab"`)),
    ).toContain('data-active="true"');
  });

  it.each([false, true])(
    "renders only the localized theme switch (dark=%s)",
    (initialDark) => {
      const html = renderToStaticMarkup(
        <AppearanceControls
          initialDark={initialDark}
          darkLabel={copy.appearance.dark}
          lightLabel={copy.appearance.light}
        />,
      );
      expect(html).not.toContain('type="range"');
      expect(html).toContain(
        `aria-label="${initialDark ? copy.appearance.light : copy.appearance.dark}"`,
      );
    },
  );
});
