import { createRequire } from "node:module";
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

describe.each(["ar", "en"] as const)("Liquid Glass shell (%s)", (locale) => {
  const copy = locale === "ar" ? ar : en;
  const labels = {
    home: copy.data.navigation.home,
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
          signedIn={signedIn}
        />,
      );
      expect(html).toContain(`aria-label="${copy.data.navigation.title}"`);
      expect(html.match(/aria-current="page"/gu)).toHaveLength(1);
      const links = html.match(/<a\b[^>]*>[\s\S]*?<\/a>/gu) ?? [];
      expect(links).toHaveLength(5);
      for (const page of ["dashboard", "lab", "decisions", "data"] as const) {
        const link = links.find((value) =>
          value.includes(`href="/${locale}/${page}"`),
        );
        expect(link).toContain(`<span>${labels[page]}</span>`);
        expect(link?.includes('aria-current="page"')).toBe(page === "lab");
      }
      expect(links[4]).toContain(
        `href="/${locale}${signedIn ? "/login" : ""}"`,
      );
    },
  );

  it("gives the appearance actions native localized controls and the light default", () => {
    const html = renderToStaticMarkup(
      <AppearanceControls
        frostLabel={copy.appearance.frost}
        darkLabel={copy.appearance.dark}
        lightLabel={copy.appearance.light}
      />,
    );
    expect(html).toContain(
      'type="range" min="0" max="100" aria-valuetext="35%" value="35"',
    );
    expect(html).toContain(
      `<span class="sr-only">${copy.appearance.frost}</span>`,
    );
    expect(html).toContain(`aria-label="${copy.appearance.dark}"`);
  });
});
