import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { parse } from "postcss";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import ar from "@/messages/ar.json";
import en from "@/messages/en.json";
import { AppearanceControls } from "./appearance-controls";
import {
  revealCommittedPage,
  WorkspaceFlow,
  WorkspaceNavigation,
} from "./workspace-navigation";

const location = vi.hoisted(() => ({ pathname: "" }));

vi.mock("next/navigation", async (load) => ({
  ...(await load<typeof import("next/navigation")>()),
  usePathname: () => location.pathname,
}));

const require = createRequire(import.meta.url);
const { renderToStaticMarkup } = require("react-dom/server") as {
  renderToStaticMarkup: (node: ReactNode) => string;
};

it("adapts one navigation between a mobile dock and desktop sidebar", () => {
  const css = parse(
    readFileSync(new URL("../../globals.css", import.meta.url), "utf8"),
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
  expect(positions).toContainEqual({
    position: "fixed",
    bottom: expect.stringContaining("safe-area-inset-bottom"),
  });
  expect(css.toString()).toContain("@media screen and (min-width: 48rem)");
  expect(css.toString()).toContain("--ft-sidebar-width: 4.5rem");
  expect(css.toString()).toContain("--ft-sidebar-width: 15rem");
  expect(css.toString()).toContain("inline-size: var(--ft-sidebar-width)");
  expect(css.toString()).toContain("inset-block: 0");
  expect(css.toString()).not.toContain("ft-workspace-nav--vertical");
});

it("reveals the new page once loading clears without intercepting navigation", () => {
  let ready = false;
  let hasMain = false;
  let notify: () => void = () => {};
  const disconnect = vi.fn();
  const observe = vi.fn();
  const layer = {
    querySelector: (selector: string) =>
      selector === "main" ? hasMain : !ready,
  };
  const veil = { parentElement: layer, dataset: {} } as unknown as HTMLElement;
  vi.stubGlobal(
    "MutationObserver",
    class {
      constructor(callback: () => void) {
        notify = callback;
      }
      observe = observe;
      disconnect = disconnect;
    },
  );

  try {
    const dispose = revealCommittedPage(veil);
    expect(veil.dataset).not.toHaveProperty("reveal");
    expect(observe).toHaveBeenCalledOnce();
    hasMain = true;
    notify();
    expect(veil.dataset).not.toHaveProperty("reveal");
    ready = true;
    notify();
    expect(veil.dataset.reveal).toBe("true");
    expect(disconnect).toHaveBeenCalledOnce();
    dispose?.();
  } finally {
    vi.unstubAllGlobals();
  }
});

it("uses only a non-blocking veil when motion is allowed on screen", () => {
  const css = parse(
    readFileSync(
      new URL("../../workspace-material.css", import.meta.url),
      "utf8",
    ),
  );
  const reveals: Array<{
    media: string | undefined;
    properties: Record<string, string>;
  }> = [];
  css.walkRules(
    '.ft-route-layer > .ft-route-veil[data-reveal="true"]',
    (rule) => {
      const properties: Record<string, string> = {};
      rule.walkDecls(({ prop, value }) => {
        properties[prop] = value;
      });
      reveals.push({
        media: rule.parent?.type === "atrule" ? rule.parent.params : undefined,
        properties,
      });
    },
  );
  expect(reveals).toEqual([
    {
      media: "screen and (prefers-reduced-motion: no-preference)",
      properties: expect.objectContaining({
        "pointer-events": "none",
        animation: "ft-route-arrival 780ms ease-out both",
      }),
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
          collapseSidebarLabel={copy.data.navigation.collapseSidebar}
          expandSidebarLabel={copy.data.navigation.expandSidebar}
        />,
      );
      expect(html).toContain(`aria-label="${copy.data.navigation.title}"`);
      expect(html).toContain('aria-expanded="false"');
      expect(html).toContain('aria-controls="ft-workspace-links"');
      expect(html).toContain(
        `aria-label="${copy.data.navigation.expandSidebar}"`,
      );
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

  it("marks the current pathname in the single responsive navigation", () => {
    location.pathname = `/${locale}/data`;
    const html = renderToStaticMarkup(
      <WorkspaceFlow
        locale={locale}
        label={copy.data.navigation.title}
        labels={labels}
        collapseSidebarLabel={copy.data.navigation.collapseSidebar}
        expandSidebarLabel={copy.data.navigation.expandSidebar}
      >
        <div>Workspace content</div>
      </WorkspaceFlow>,
    );
    expect(html).toContain(`aria-label="${copy.data.navigation.title}"`);
    expect(html).toContain(
      '<div class="ft-route-layer"><div>Workspace content</div></div>',
    );
    expect(html).not.toContain("ft-route-veil");
    expect(html.match(/<nav\b/gu)).toHaveLength(1);
    const anchors = html.match(/<a\b[^>]*>/gu) ?? [];
    const active = anchors.filter((tag) => tag.includes('data-active="true"'));
    expect(active).toHaveLength(1);
    for (const tag of active) {
      expect(tag).toContain(`href="/${locale}/data"`);
      expect(tag).toContain('aria-current="page"');
    }
  });

  it("uses the published bottom dock and icon rail only on the overview", () => {
    const renderRoute = (route: string) => {
      location.pathname = `/${locale}/${route}`;
      return renderToStaticMarkup(
        <WorkspaceFlow
          locale={locale}
          label={copy.data.navigation.title}
          labels={labels}
          accountLabel={copy.onboarding.openAccount}
          collapseSidebarLabel={copy.data.navigation.collapseSidebar}
          expandSidebarLabel={copy.data.navigation.expandSidebar}
        >
          <main>Workspace content</main>
        </WorkspaceFlow>,
      );
    };

    const overview = renderRoute("dashboard");
    expect(overview.match(/<nav\b/gu)).toHaveLength(2);
    expect(overview).toContain("dash-dock--rail");
    expect(overview).not.toContain("ft-workspace-nav");
    expect(overview.match(/aria-current="page"/gu)).toHaveLength(2);
    expect(overview).toContain(`href="/${locale}/login"`);

    for (const route of ["lab", "decisions", "data"]) {
      const otherPage = renderRoute(route);
      expect(otherPage.match(/<nav\b/gu)).toHaveLength(1);
      expect(otherPage).toContain("ft-workspace-nav");
      expect(otherPage).not.toContain("dash-dock");
    }
  });

  it.each(["login", "welcome", "decisions/print"])(
    "leaves the existing experience untouched on %s",
    (route) => {
      location.pathname = `/${locale}/${route}`;
      const html = renderToStaticMarkup(
        <WorkspaceFlow
          locale={locale}
          label={copy.data.navigation.title}
          labels={labels}
          collapseSidebarLabel={copy.data.navigation.collapseSidebar}
          expandSidebarLabel={copy.data.navigation.expandSidebar}
        >
          <div>Page content</div>
        </WorkspaceFlow>,
      );
      expect(html).toContain("Page content");
      expect(html).not.toContain("ft-workspace-nav");
      expect(html).not.toContain("ft-route-veil");
    },
  );

  it.each([
    "onboarding",
    "settings",
    "settings/invite",
    "legal/privacy",
    "legal/terms",
  ])("uses the same reveal without adding docks on %s", (route) => {
    location.pathname = `/${locale}/${route}`;
    const html = renderToStaticMarkup(
      <WorkspaceFlow
        locale={locale}
        label={copy.data.navigation.title}
        labels={labels}
        collapseSidebarLabel={copy.data.navigation.collapseSidebar}
        expandSidebarLabel={copy.data.navigation.expandSidebar}
      >
        <main>Page content</main>
      </WorkspaceFlow>,
    );
    expect(html).toContain('class="ft-route-veil" aria-hidden="true"');
    expect(html).not.toContain("ft-workspace-nav");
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
