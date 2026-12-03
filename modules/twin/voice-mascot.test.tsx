import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { Children, isValidElement, type ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { VoiceMascot } from "./voice-mascot";

const require = createRequire(import.meta.url);
const { renderToStaticMarkup } = require("react-dom/server") as {
  renderToStaticMarkup: (node: ReactNode) => string;
};

// Drive the actual effects and callbacks, with a stand-in rather than a DOM,
// browser or real WebGL renderer. The SSR markup tests run unmocked separately.
const hooks = vi.hoisted(() => ({
  cursor: 0,
  slots: [] as unknown[],
  effects: new Map<
    number,
    { deps: readonly unknown[]; cleanup?: () => void }
  >(),
  pending: [] as Array<() => void>,
}));

vi.mock("react", async (load) => ({
  ...(await load<typeof import("react")>()),
  useState(initial: unknown) {
    const value = (hooks.slots[hooks.cursor++] ??= { current: initial }) as {
      current: unknown;
    };
    return [
      value.current,
      (next: unknown) => {
        value.current = typeof next === "function" ? next(value.current) : next;
      },
    ];
  },
  useRef(initial: unknown) {
    return (hooks.slots[hooks.cursor++] ??= { current: initial });
  },
  useCallback(callback: unknown) {
    return (hooks.slots[hooks.cursor++] ??= callback);
  },
  useEffect(effect: () => void | (() => void), deps: readonly unknown[]) {
    const slot = hooks.cursor++;
    const previous = hooks.effects.get(slot);
    if (previous && deps.every((dep, i) => Object.is(dep, previous.deps[i])))
      return;
    hooks.pending.push(() => {
      previous?.cleanup?.();
      hooks.effects.set(slot, { deps, cleanup: effect() || undefined });
    });
  },
  useId: () => "fixture-fin",
}));

vi.mock("next/dynamic", () => ({
  default: () =>
    function CanvasFixture() {
      return <canvas data-fixture="fin" />;
    },
}));

type ArtProps = {
  children?: ReactNode;
  ref?: { current: EventTarget | null };
  "data-fin-ready"?: boolean;
  "data-fin-phase"?: string;
  "data-fin-visible"?: boolean;
  onReady?: () => void;
  onUnavailable?: () => void;
  reducedMotion?: boolean;
};

function canvasProps(node: ReactNode): ArtProps | undefined {
  for (const child of Children.toArray(node)) {
    if (!isValidElement<ArtProps>(child)) continue;
    if (child.props.onReady) return child.props;
    const nested = canvasProps(child.props.children);
    if (nested) return nested;
  }
}

function render(element: EventTarget) {
  hooks.cursor = 0;
  const art = VoiceMascot({ listening: false });
  if (!isValidElement<ArtProps>(art) || !art.props.ref)
    throw new Error("Expected the reserved art region");
  art.props.ref.current = element;
  return {
    phase: art.props["data-fin-phase"],
    ready: art.props["data-fin-ready"],
    visible: art.props["data-fin-visible"],
    canvas: canvasProps(art),
    html: renderToStaticMarkup(art),
  };
}

function flushEffects() {
  for (const effect of hooks.pending.splice(0)) effect();
}

function mount({ supported = true, hidden = false } = {}) {
  vi.useFakeTimers();
  const art = Object.assign(new EventTarget(), {
    parentElement: new EventTarget(),
  });
  const motion = Object.assign(new EventTarget(), { matches: true });
  const getContext = vi.fn(() =>
    supported ? { isContextLost: () => false, getExtension: () => null } : null,
  );
  const page = Object.assign(new EventTarget(), {
    hidden,
    createElement: vi.fn(() => ({ getContext })),
  });
  vi.stubGlobal("window", {
    matchMedia: () => motion,
    setTimeout,
    clearTimeout,
  });
  vi.stubGlobal("document", page);
  let notify: ((entries: { isIntersecting: boolean }[]) => void) | undefined;
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(change: (entries: { isIntersecting: boolean }[]) => void) {
        notify = change;
      }
      observe() {}
      disconnect() {}
    },
  );
  const intersect = (isIntersecting: boolean) => notify?.([{ isIntersecting }]);
  return { art, getContext, intersect, page };
}

afterEach(() => {
  for (const { cleanup } of hooks.effects.values()) cleanup?.();
  hooks.effects.clear();
  hooks.slots.length = 0;
  hooks.pending.length = 0;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function expectFallback(art: EventTarget) {
  const result = render(art);
  expect(result).toMatchObject({
    phase: "fallback",
    ready: false,
    canvas: undefined,
  });
  expect(result.html).not.toMatch(/lab-voice-live|<canvas\b/u);
  expect(result.html).toMatch(
    /<svg\b[^>]*class="lab-voice-mascot"[^>]*aria-hidden="true"/u,
  );
  const eyes = result.html.match(
    /<g\b[^>]*class="lab-voice-mascot-eyes"[^>]*>([\s\S]*?)<\/g>/u,
  );
  expect(eyes?.[1].match(/<ellipse\b/gu)).toHaveLength(2);
}

it("keeps the reserved slot empty before probing and shows the canvas only after ready", () => {
  const { art, getContext, intersect } = mount();
  const waiting = render(art);
  expect(waiting).toMatchObject({
    phase: "waiting",
    ready: false,
    canvas: undefined,
  });
  expect(waiting.html).not.toMatch(/lab-voice-mascot|<canvas\b/u);
  expect(getContext).not.toHaveBeenCalled();
  flushEffects();

  const loading = render(art);
  expect(loading).toMatchObject({
    phase: "loading",
    ready: false,
    visible: false,
    canvas: { reducedMotion: true },
  });
  expect(loading.html).not.toContain("lab-voice-mascot");
  expect(loading.html).toContain('class="lab-voice-live"');
  expect(getContext).toHaveBeenCalledExactlyOnceWith("webgl2", {
    powerPreference: "low-power",
  });
  flushEffects();
  expect(vi.getTimerCount()).toBe(1);

  loading.canvas?.onReady?.();
  const ready = render(art);
  expect(ready).toMatchObject({ phase: "ready", ready: true });
  expect(ready.html).toContain('<canvas data-fixture="fin"');
  expect(ready.html).not.toContain("lab-voice-mascot");
  flushEffects();
  expect(vi.getTimerCount()).toBe(0);
  intersect(true);
  expect(render(art)).toMatchObject({ phase: "ready", visible: true });

  const css = readFileSync(
    new URL("../../app/[locale]/lab/lab.css", import.meta.url),
    "utf8",
  );
  expect(css).toMatch(/\.lab-voice-live\s*\{[^}]*\bopacity:\s*0\s*;/u);
  expect(css).toMatch(
    /\.lab-voice-art\[data-fin-(?:ready="true"|phase="ready")\]\s+\.lab-voice-live\s*\{[^}]*\bopacity:\s*1\s*;/u,
  );
});

it("defers the probe in a hidden document and uses SVG only once unsupported WebGL is known", () => {
  const { art, getContext, page } = mount({ supported: false, hidden: true });
  render(art);
  flushEffects();
  expect(render(art).phase).toBe("waiting");
  expect(getContext).not.toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(0);

  page.hidden = false;
  page.dispatchEvent(new Event("visibilitychange"));
  expectFallback(art);
  expect(getContext).toHaveBeenCalledOnce();
});

it("fails over at the load deadline and ignores a late ready callback", () => {
  const { art } = mount();
  render(art);
  flushEffects();
  const loading = render(art);
  flushEffects();
  vi.advanceTimersByTime(7_999);
  expect(render(art).phase).toBe("loading");
  vi.advanceTimersByTime(1);
  expectFallback(art);
  loading.canvas?.onReady?.();
  expectFallback(art);
});

it.each(["renderer error", "WebGL context loss"] as const)(
  "uses the SVG after %s and cannot late-swap it back",
  (cause) => {
    const { art } = mount();
    render(art);
    flushEffects();
    const loading = render(art);
    flushEffects();
    if (cause === "renderer error") loading.canvas?.onUnavailable?.();
    else {
      loading.canvas?.onReady?.();
      expect(render(art).phase).toBe("ready");
      flushEffects();
      art.dispatchEvent(new Event("webglcontextlost"));
    }
    expectFallback(art);
    loading.canvas?.onReady?.();
    expectFallback(art);
  },
);
