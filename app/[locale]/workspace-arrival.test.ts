import { afterEach, expect, it, vi } from "vitest";
import { watchWorkspaceArrival } from "./workspace-arrival";

function card(top: number, { focused = false, loading = false } = {}) {
  const cancel = vi.fn();
  const animate = vi.fn(() => ({ cancel }));
  const child = { animate, matches: () => false };
  const panel = {
    animate: vi.fn(),
    children: [child],
    contains: (node: unknown) => node === child,
    getBoundingClientRect: () => ({ top, height: 48 }),
    matches: (selector: string) => selector === ":focus-within" && focused,
    querySelector: () => (loading ? {} : null),
  };
  return { panel, child, animate, cancel };
}

function mount({ reduced = false } = {}) {
  let notify: (() => void) | undefined;
  const observer = {
    observe: vi.fn(() => {
      observer.connected = true;
    }),
    disconnect: vi.fn(() => {
      observer.connected = false;
    }),
    connected: false,
  };
  const preference = Object.assign(new EventTarget(), { matches: reduced });
  const state = {
    mainReady: false,
    loading: true,
    panels: [] as ReturnType<typeof card>["panel"][],
  };
  const main = {
    querySelectorAll: () => state.panels,
    querySelector: () => (state.loading ? {} : null),
  };
  const layer = Object.assign(new EventTarget(), {
    animate: vi.fn(),
    querySelector: vi.fn((selector: string) =>
      selector.startsWith("main[data-workspace-surface=") && state.mainReady
        ? main
        : null,
    ),
  });

  vi.stubGlobal("window", { matchMedia: vi.fn(() => preference) });
  vi.stubGlobal(
    "MutationObserver",
    class {
      constructor(callback: () => void) {
        notify = callback;
      }
      observe = observer.observe;
      disconnect = observer.disconnect;
    },
  );

  return {
    state,
    preference,
    observer,
    notify: () => {
      if (observer.connected) notify?.();
    },
    layer: layer as unknown as HTMLElement,
  };
}

afterEach(() => vi.unstubAllGlobals());

it("waits for the destination and settles actual text into stationary cards in visual row order", () => {
  const { state, notify, observer, layer } = mount();
  const lower = card(180);
  const upper = card(54);
  const sameRow = card(56);
  const focused = card(250, { focused: true });
  state.panels = [lower.panel, upper.panel, focused.panel, sameRow.panel];
  const dispose = watchWorkspaceArrival(layer, "data");
  expect(upper.animate).not.toHaveBeenCalled();
  expect(layer.querySelector).toHaveBeenCalledWith(
    'main[data-workspace-surface="data"]',
  );

  state.mainReady = true;
  state.loading = false;
  notify();
  const frames = [
    { opacity: 0.14, translate: "0 -10px" },
    { opacity: 1, translate: "0 0" },
  ];
  expect(upper.animate).toHaveBeenCalledWith(
    frames,
    expect.objectContaining({ delay: 0, fill: "backwards" }),
  );
  expect(sameRow.animate).toHaveBeenCalledWith(
    frames,
    expect.objectContaining({ delay: 0 }),
  );
  expect(lower.animate).toHaveBeenCalledWith(
    frames,
    expect.objectContaining({ delay: 55 }),
  );
  expect(upper.panel.animate).not.toHaveBeenCalled();
  expect(focused.animate).not.toHaveBeenCalled();
  expect(observer.disconnect).toHaveBeenCalledOnce();

  const samePageEdit = card(350);
  state.panels.push(samePageEdit.panel);
  notify();
  expect(samePageEdit.animate).not.toHaveBeenCalled();
  dispose?.();
});

it("reveals the decisions list before pending detail and does not replay it", () => {
  const { state, notify, observer, layer } = mount();
  state.mainReady = true;
  const list = card(60);
  const pending = card(62, { loading: true });
  state.panels = [list.panel, pending.panel];
  const dispose = watchWorkspaceArrival(layer, "decisions");
  expect(list.animate).toHaveBeenCalledOnce();
  expect(pending.animate).not.toHaveBeenCalled();
  expect(observer.disconnect).not.toHaveBeenCalled();

  const detail = card(62);
  state.panels = [list.panel, detail.panel];
  state.loading = false;
  notify();
  expect(list.animate).toHaveBeenCalledOnce();
  expect(detail.animate).toHaveBeenCalledOnce();
  dispose?.();
});

it("skips reduced motion or print, and cancels active motion if the preference changes", () => {
  const disabled = mount({ reduced: true });
  expect(watchWorkspaceArrival(disabled.layer, "dashboard")).toBeUndefined();
  expect(disabled.observer.observe).not.toHaveBeenCalled();

  const { state, preference, layer } = mount();
  state.mainReady = true;
  state.loading = false;
  const content = card(30);
  state.panels = [content.panel];
  const dispose = watchWorkspaceArrival(layer, "dashboard");
  expect(content.animate).toHaveBeenCalledOnce();
  preference.matches = true;
  preference.dispatchEvent(new Event("change"));
  expect(content.cancel).toHaveBeenCalledOnce();
  dispose?.();
});
