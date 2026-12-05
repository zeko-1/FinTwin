export const workspaceTabs = ["dashboard", "lab", "decisions", "data"] as const;

export type WorkspaceTab = (typeof workspaceTabs)[number];

const storageKey = "fintwin:last-workspace-route";

export function rememberWorkspaceRoute(locale: string, tab: WorkspaceTab) {
  try {
    window.localStorage.setItem(storageKey, `/${locale}/${tab}`);
  } catch {
    // Storage can be unavailable in private mode; navigation still works.
  }
}

export function readLastWorkspaceRoute(locale: string): WorkspaceTab | null {
  try {
    const stored = window.localStorage.getItem(storageKey);
    const [, storedLocale, route] = stored?.split("/") ?? [];
    if (storedLocale !== locale) return null;
    return workspaceTabs.find((tab) => tab === route) ?? null;
  } catch {
    return null;
  }
}
