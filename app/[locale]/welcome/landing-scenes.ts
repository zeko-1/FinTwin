import { useEffect, useRef, useSyncExternalStore } from "react";

export const landingScenes = {
  home: { hash: "", id: "landing-home", title: "landing-home-title" },
  how: {
    hash: "#how-it-works",
    id: "how-it-works",
    title: "landing-how-title",
  },
  inside: {
    hash: "#inside-fintwin",
    id: "inside-fintwin",
    title: "landing-inside-title",
  },
  about: {
    hash: "#about",
    id: "about",
    title: "landing-about-title",
  },
  why: {
    hash: "#why-us",
    id: "why-us",
    title: "landing-why-title",
  },
} as const;
export const order = ["home", "how", "inside", "about", "why"] as const;
const sceneChange = "fintwin-landing-scene";
export type Scene = (typeof order)[number];

function getScene(): Scene {
  return (
    order.find((scene) => landingScenes[scene].hash === location.hash) ?? "home"
  );
}

function adjacentScene(forward: boolean): Scene {
  const current = order.indexOf(getScene());
  return order[
    forward ? (current + 1) % order.length : Math.max(0, current - 1)
  ];
}

function subscribe(update: () => void) {
  window.addEventListener("hashchange", update);
  window.addEventListener(sceneChange, update);
  return () => {
    window.removeEventListener("hashchange", update);
    window.removeEventListener(sceneChange, update);
  };
}

function showScene(next: Scene) {
  if (next === getScene()) return;
  const url = new URL(location.href);
  url.hash = landingScenes[next].hash;
  // A wheel gesture switches a scene on the same page, not the browser's history.
  history.replaceState(history.state, "", url);
  const panel = document.getElementById(landingScenes[next].id);
  if (panel) panel.scrollTop = 0;
  window.dispatchEvent(new Event(sceneChange));
}

function canScroll(
  panel: HTMLElement | null,
  down: boolean,
  top = panel?.scrollTop ?? 0,
) {
  if (!panel) return false;
  return down ? top + panel.clientHeight < panel.scrollHeight - 2 : top > 2;
}

export function useLandingScenes() {
  const scene = useSyncExternalStore<Scene>(subscribe, getScene, () => "home");
  const stage = useRef<HTMLElement>(null);

  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const panelFor = (target: EventTarget | null) =>
      target instanceof Element
        ? target.closest<HTMLElement>(".landing-panel")
        : null;
    let wheelTotal = 0;
    let lastWheel = 0;
    let wheelDirection = 0;
    let movedInBurst = false;
    let readInBurst = false;
    let touch:
      | { x: number; y: number; panel: HTMLElement | null; top: number }
      | undefined;

    function wheel(event: WheelEvent) {
      const { deltaMode, deltaX, deltaY } = event;
      if (
        event.ctrlKey ||
        event.metaKey ||
        Math.abs(deltaX) >= Math.abs(deltaY)
      )
        return;
      const now = performance.now();
      if (now - lastWheel > 170) {
        wheelTotal = 0;
        movedInBurst = false;
        readInBurst = false;
      }
      lastWheel = now;
      if (!movedInBurst && canScroll(panelFor(event.target), deltaY > 0)) {
        wheelTotal = 0;
        readInBurst = true;
        return;
      }
      if (event.cancelable) event.preventDefault();
      if (movedInBurst || readInBurst) return;
      if (wheelDirection !== Math.sign(deltaY)) wheelTotal = 0;
      wheelDirection = Math.sign(deltaY);
      wheelTotal +=
        deltaY *
        (deltaMode === 1 ? 16 : deltaMode === 2 ? window.innerHeight : 1);
      if (Math.abs(wheelTotal) >= 46) {
        showScene(adjacentScene(wheelTotal > 0));
        movedInBurst = true;
        wheelTotal = 0;
      }
    }

    function touchStart(event: TouchEvent) {
      const point = event.touches.length === 1 ? event.touches[0] : null;
      const panel = panelFor(event.target);
      touch = point
        ? {
            x: point.clientX,
            y: point.clientY,
            panel,
            top: panel?.scrollTop ?? 0,
          }
        : undefined;
    }

    function touchEnd(event: TouchEvent) {
      const start = touch;
      touch = undefined;
      if (!start || event.touches.length) return;
      const point = event.changedTouches[0];
      if (!point) return;
      const vertical = start.y - point.clientY;
      if (
        Math.abs(vertical) < 44 ||
        Math.abs(vertical) <= Math.abs(start.x - point.clientX) ||
        canScroll(start.panel, vertical > 0, start.top)
      )
        return;
      showScene(adjacentScene(vertical > 0));
    }

    function touchCancel() {
      touch = undefined;
    }

    function key(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        (event.target instanceof Element &&
          event.target.closest(
            "input, textarea, select, [contenteditable], [role='slider']",
          ))
      )
        return;
      const forward = ["PageDown", "ArrowDown", "End"].includes(event.key);
      const backward = ["PageUp", "ArrowUp", "Home"].includes(event.key);
      if ((!forward && !backward) || canScroll(panelFor(event.target), forward))
        return;
      const next =
        event.key === "Home"
          ? "home"
          : event.key === "End"
            ? order[order.length - 1]
            : adjacentScene(forward);
      event.preventDefault();
      if (next === getScene()) return;
      const fromPanel = panelFor(document.activeElement);
      showScene(next);
      if (fromPanel) {
        requestAnimationFrame(() =>
          document
            .getElementById(landingScenes[next].title)
            ?.focus({ preventScroll: true }),
        );
      }
    }

    element.addEventListener("wheel", wheel, { passive: false });
    element.addEventListener("touchstart", touchStart, { passive: true });
    element.addEventListener("touchend", touchEnd, { passive: true });
    element.addEventListener("touchcancel", touchCancel, { passive: true });
    window.addEventListener("keydown", key);
    return () => {
      element.removeEventListener("wheel", wheel);
      element.removeEventListener("touchstart", touchStart);
      element.removeEventListener("touchend", touchEnd);
      element.removeEventListener("touchcancel", touchCancel);
      window.removeEventListener("keydown", key);
    };
  }, []);

  return { scene, stage, showScene };
}
