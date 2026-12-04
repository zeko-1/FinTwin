export const pendingWorkspaceContent = ".ft-workspace-pending, .ft-skeleton";

const panels = {
  dashboard: ".dash-main-grid .dash-card, .dash-state, .dash-saved",
  data: ".data-source, .data-summary-card, .data-transactions, .data-form-actions, .data-notice, .data-empty, .data-load-error, .data-footer",
  lab: ".lab-flow > .lab-twin, .lab-flow > .lab-manual, .ft-stage > .lab-state, .lab-run > .lab-result > .lab-heading-row",
  decisions:
    ".dec-list > ul, .dec-list > p, .dec-summary, .dec-layout > .lab-state, .ft-stage > .lab-state",
} as const;

type Surface = keyof typeof panels;

function panelContent(panel: HTMLElement): Element[] {
  // Leave the surface itself in place. A whole list is one group, but ordinary
  // card bodies (including the text in a source button) settle over the card.
  if (panel.matches("ul, p")) return [panel];
  const children = Array.from(panel.children).filter(
    (child) => !child.matches("[hidden], .sr-only, input[type='file']"),
  );
  return children.length ? children : [panel];
}

export function watchWorkspaceArrival(layer: HTMLElement, surface: Surface) {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce), print");
  if (reduced.matches || typeof layer.animate !== "function") return;

  const seen = new WeakSet<HTMLElement>();
  const playing = new Map<HTMLElement, Animation[]>();

  const reveal = () => {
    const main = layer.querySelector(
      `main[data-workspace-surface="${surface}"]`,
    );
    if (!main) return;

    // Measure first, then animate. Some desktop/mobile grids display cards in
    // a different order from the DOM. Cards on the same row enter together.
    const ready = Array.from(
      main.querySelectorAll<HTMLElement>(panels[surface]),
    )
      .filter(
        (panel) => !seen.has(panel) && !panel.querySelector(".ft-skeleton"),
      )
      .map((panel) => ({ panel, bounds: panel.getBoundingClientRect() }))
      .filter(({ bounds }) => bounds.height > 0)
      .sort((a, b) => a.bounds.top - b.bounds.top);

    let rowTop = ready[0]?.bounds.top ?? 0;
    let row = 0;
    for (const { panel, bounds } of ready) {
      seen.add(panel);
      if (bounds.top - rowTop > 10) {
        row++;
        rowTop = bounds.top;
      }
      if (panel.matches(":focus-within")) continue;
      const animations = panelContent(panel).map((content) =>
        content.animate(
          [
            { opacity: 0.14, translate: "0 -10px" },
            { opacity: 1, translate: "0 0" },
          ],
          {
            duration: 360,
            delay: Math.min(row, 5) * 55,
            easing: "cubic-bezier(0.2, 0.75, 0.28, 1)",
            fill: "backwards",
          },
        ),
      );
      playing.set(panel, animations);
    }

    // Saved decisions can load the list before the detail. Reveal each piece
    // when it is ready, then stop watching normal same-page edits and filters.
    if (!main.querySelector(".ft-skeleton")) observer.disconnect();
  };

  const observer = new MutationObserver(reveal);
  const cancel = (panel: HTMLElement, animations: Animation[]) => {
    animations.forEach((animation) => animation.cancel());
    playing.delete(panel);
  };
  const focus = (event: FocusEvent) => {
    if (!(event.target instanceof Node)) return;
    for (const [panel, animations] of playing)
      if (panel.contains(event.target)) cancel(panel, animations);
  };
  const stopMotion = () => {
    observer.disconnect();
    for (const [panel, animations] of playing) cancel(panel, animations);
  };
  const preference = () => {
    if (reduced.matches) stopMotion();
  };

  layer.addEventListener("focusin", focus);
  reduced.addEventListener("change", preference);
  observer.observe(layer, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["class"],
  });
  reveal();

  return () => {
    stopMotion();
    layer.removeEventListener("focusin", focus);
    reduced.removeEventListener("change", preference);
  };
}
