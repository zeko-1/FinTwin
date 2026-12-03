import { Children, isValidElement, type ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import {
  DEMO_DISTRIBUTOR_SNAPSHOT as snapshot,
  DEMO_GROWTH_OVERRIDES,
} from "@/fixtures/saudi-distributor";
import { runScenario } from "@/modules/cash-engine";
import { TankStage } from "@/modules/cash-lab/tank-stage";

// Drive the real stage transitions without a DOM or WebGL dependency. The
// canvas callbacks stand in for renderer commit and WebGL context loss.
const hooks = vi.hoisted(() => ({
  index: 0,
  slots: [] as unknown[],
  effects: new Map<
    number,
    { dependencies: readonly unknown[]; cleanup?: () => void }
  >(),
  pending: [] as Array<() => void>,
}));

vi.mock("react", async (load) => ({
  ...(await load<typeof import("react")>()),
  useState(initial: unknown) {
    const index = hooks.index++;
    const slot = (hooks.slots[index] ??= { value: initial }) as {
      value: unknown;
    };
    return [slot.value, (value: unknown) => (slot.value = value)];
  },
  useCallback(callback: unknown) {
    return (hooks.slots[hooks.index++] ??= callback);
  },
  useEffect(
    effect: () => void | (() => void),
    dependencies: readonly unknown[],
  ) {
    const index = hooks.index++;
    const prior = hooks.effects.get(index);
    if (
      prior?.dependencies.length === dependencies.length &&
      dependencies.every((value, offset) =>
        Object.is(prior.dependencies[offset], value),
      )
    )
      return;
    hooks.pending.push(() => {
      prior?.cleanup?.();
      const cleanup = effect();
      hooks.effects.set(index, { dependencies, cleanup: cleanup || undefined });
    });
  },
}));

vi.mock("next/dynamic", () => ({ default: () => () => null }));
vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

const run = runScenario(
  snapshot,
  {
    id: "tank-stage-scenario",
    snapshotId: snapshot.id,
    companyId: snapshot.companyId,
    name: "Tank stage fixture",
    overrides: DEMO_GROWTH_OVERRIDES,
    createdAt: snapshot.createdAt,
  },
  { id: "tank-stage-run", ranAt: snapshot.createdAt, confirmedByUser: true },
);

type Markup = {
  className?: string;
  role?: string;
  children?: ReactNode;
  "data-tank-state"?: string;
  "data-tank-ready"?: boolean;
  onReady?: () => void;
  onUnavailable?: () => void;
  reducedMotion?: boolean;
};

function inspect(node: ReactNode): Markup[] {
  return Children.toArray(node).flatMap((item) =>
    isValidElement<Markup>(item)
      ? [item.props, ...inspect(item.props.children)]
      : [],
  );
}

const fallback = <div className="fixture-fallback-chart" />;

function render(result = run) {
  hooks.index = 0;
  const props = inspect(
    TankStage({
      run: result,
      month: 1,
      optionMonth: null,
      comparisonMode: "minimum",
      rtl: true,
      fallback,
    }),
  );
  const byClass = (name: string) =>
    props.find(({ className }) => className?.split(" ").includes(name));
  return {
    state: byClass("lab-stage-visual")?.["data-tank-state"],
    stage: byClass("lab-tank-stage"),
    pending: byClass("lab-tank-pending"),
    fallback: byClass("fixture-fallback-chart"),
    canvas: props.find(({ onReady }) => onReady),
    status: props
      .filter(({ role }) => role === "status")
      .map(({ children }) => children),
  };
}

function flushEffects() {
  for (const effect of hooks.pending.splice(0)) effect();
}

function mount({ wide = true, supported = true, reducedMotion = false } = {}) {
  vi.useFakeTimers();
  const width = Object.assign(new EventTarget(), { matches: wide });
  const motion = Object.assign(new EventTarget(), { matches: reducedMotion });
  const createElement = vi.fn(() => ({
    getContext: () =>
      supported
        ? { isContextLost: () => false, getExtension: () => null }
        : null,
  }));
  vi.stubGlobal("window", {
    matchMedia: (query: string) =>
      query.includes("min-width") ? width : motion,
    setTimeout,
    clearTimeout,
  });
  vi.stubGlobal("document", { createElement });
  return { createElement, width };
}

afterEach(() => {
  for (const { cleanup } of hooks.effects.values()) cleanup?.();
  hooks.effects.clear();
  hooks.slots.length = 0;
  hooks.pending.length = 0;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("reserves the dark stage before probing and never mounts the chart for a healthy tank", () => {
  const { createElement } = mount({ reducedMotion: true });
  expect(render()).toMatchObject({
    state: "checking",
    stage: { "data-tank-ready": false },
    canvas: undefined,
    fallback: undefined,
    status: ["loadingTanks"],
  });
  expect(createElement).not.toHaveBeenCalled();
  flushEffects();

  const pending = render();
  expect(pending).toMatchObject({
    state: "loading",
    stage: { "data-tank-ready": false },
    pending: { className: "lab-tank-canvas lab-tank-pending" },
    canvas: { reducedMotion: true },
    fallback: undefined,
    status: ["loadingTanks"],
  });
  expect(createElement).toHaveBeenCalledExactlyOnceWith("canvas");
  flushEffects();
  expect(vi.getTimerCount()).toBe(1);

  pending.canvas?.onReady?.();
  expect(render()).toMatchObject({
    state: "ready",
    stage: { "data-tank-ready": true },
    pending: undefined,
    fallback: undefined,
    status: [],
  });
  flushEffects();
  expect(vi.getTimerCount()).toBe(0);
  vi.advanceTimersByTime(10_000);
  expect(render().state).toBe("ready");
});

it.each([
  {
    width: false,
    supported: true,
    state: "compact",
    notice: "fallbackCompact",
  },
  {
    width: true,
    supported: false,
    state: "unavailable",
    notice: "fallbackUnavailable",
  },
] as const)(
  "shows the 2D chart once $state is confirmed",
  ({ width, supported, state, notice }) => {
    const { createElement } = mount({ wide: width, supported });
    expect(render().fallback).toBeUndefined();
    flushEffects();
    expect(render()).toMatchObject({
      state,
      stage: undefined,
      canvas: undefined,
      fallback: { className: "fixture-fallback-chart" },
      status: [notice],
    });
    expect(createElement).toHaveBeenCalledTimes(width ? 1 : 0);
  },
);

it("falls back when a WebGL viewport never becomes ready", () => {
  mount();
  render();
  flushEffects();
  expect(render().state).toBe("loading");
  flushEffects();
  vi.advanceTimersByTime(9_999);
  expect(render().fallback).toBeUndefined();
  vi.advanceTimersByTime(1);
  expect(render()).toMatchObject({
    state: "unavailable",
    canvas: undefined,
    fallback: { className: "fixture-fallback-chart" },
    status: ["fallbackUnavailable"],
  });
});

it("uses the 2D chart if a ready tank loses its WebGL context", () => {
  mount();
  render();
  flushEffects();
  const pending = render();
  flushEffects();
  pending.canvas?.onReady?.();
  const ready = render();
  expect(ready.state).toBe("ready");
  flushEffects();
  ready.canvas?.onUnavailable?.();
  expect(render()).toMatchObject({
    state: "unavailable",
    fallback: { className: "fixture-fallback-chart" },
    status: ["fallbackUnavailable"],
  });
});

it("can grow out of the compact chart without leaving it behind the loading tank", () => {
  const { width } = mount({ wide: false });
  render();
  flushEffects();
  expect(render().state).toBe("compact");
  width.matches = true;
  width.dispatchEvent(new Event("change"));
  expect(render()).toMatchObject({ state: "loading", fallback: undefined });
});

it("keeps the chart available immediately when the plan has no alternative tank", () => {
  const { createElement } = mount();
  expect(render({ ...run, options: [] })).toMatchObject({
    stage: undefined,
    fallback: { className: "fixture-fallback-chart" },
  });
  flushEffects();
  expect(createElement).not.toHaveBeenCalled();
});
