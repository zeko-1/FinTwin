const surfaces = [
  ".ft-stage .ft-glass-inset",
  ".ft-stage .dash-card",
  ".ft-stage .dash-kpi",
  ".ft-stage .data-card",
  ".ft-stage .lab-card",
  ".ft-stage .decisions-card",
].join(",");

export function trackGlassHighlights() {
  const motion = window.matchMedia(
    "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)",
  );
  let surface: HTMLElement | null = null;
  let point: [number, number] = [0, 0];
  let frame = 0;

  function clear() {
    if (surface) delete surface.dataset.ftLit;
    surface = null;
    window.cancelAnimationFrame(frame);
    frame = 0;
  }

  function move(event: PointerEvent) {
    if (
      !motion.matches ||
      event.pointerType === "touch" ||
      !(event.target instanceof Element)
    )
      return;
    const next = event.target.closest<HTMLElement>(surfaces);
    if (next !== surface) {
      clear();
      surface = next;
    }
    if (!surface) return;
    point = [event.clientX, event.clientY];
    if (frame) return;
    frame = window.requestAnimationFrame(() => {
      frame = 0;
      if (!surface?.isConnected) return;
      const rect = surface.getBoundingClientRect();
      surface.style.setProperty("--ft-pointer-x", `${point[0] - rect.left}px`);
      surface.style.setProperty("--ft-pointer-y", `${point[1] - rect.top}px`);
      surface.dataset.ftLit = "";
    });
  }

  function leave(event: PointerEvent) {
    if (
      !(event.relatedTarget instanceof Node) ||
      !surface?.contains(event.relatedTarget)
    )
      clear();
  }

  document.addEventListener("pointermove", move, { passive: true });
  document.addEventListener("pointerout", leave);
  window.addEventListener("blur", clear);
  motion.addEventListener("change", clear);
  return () => {
    clear();
    motion.removeEventListener("change", clear);
    window.removeEventListener("blur", clear);
    document.removeEventListener("pointerout", leave);
    document.removeEventListener("pointermove", move);
  };
}
