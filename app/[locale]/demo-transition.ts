export const DEMO_COVER_MS = 380;
const REVEAL_MS = 860;
let guard: number | undefined;

function resetAfter(ms: number) {
  window.clearTimeout(guard);
  guard = window.setTimeout(() => {
    delete document.documentElement.dataset.ftDemoTransition;
  }, ms);
}

export function coverDemoEntry() {
  document.documentElement.dataset.ftDemoTransition = "covering";
  resetAfter(7000);
}

export function revealDemoWhenReady(layer: HTMLElement) {
  const root = document.documentElement;
  let started = false;
  let readyFrame = 0;
  let deadline = 0;

  const reveal = () => {
    if (started) return;
    started = true;
    watcher.disconnect();
    window.clearTimeout(deadline);
    // Keep the cover in place through the first committed dashboard frame.
    readyFrame = window.requestAnimationFrame(() => {
      root.dataset.ftDemoTransition = "revealing";
      resetAfter(REVEAL_MS + 80);
    });
  };

  const check = () => {
    const workspace = layer.querySelector(".dash-content");
    if (workspace && !workspace.querySelector(".ft-skeleton")) reveal();
  };
  const watcher = new MutationObserver(check);
  watcher.observe(layer, { childList: true, subtree: true });
  deadline = window.setTimeout(reveal, 650);
  check();

  return () => {
    watcher.disconnect();
    window.cancelAnimationFrame(readyFrame);
    window.clearTimeout(deadline);
  };
}
