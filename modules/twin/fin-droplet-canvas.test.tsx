import { createRequire } from "node:module";
import type { ReactElement } from "react";
import { expect, it, vi } from "vitest";
import FinDropletCanvas from "./fin-droplet-canvas";

const { renderToStaticMarkup } = createRequire(import.meta.url)(
  "react-dom/server",
) as { renderToStaticMarkup: (element: ReactElement) => string };

it("makes the WebGL wrapper transparent to the native microphone button's pointer events", () => {
  const html = renderToStaticMarkup(
    <FinDropletCanvas
      pointer={{ current: { x: 0, y: 0, inside: false } }}
      listening={false}
      reducedMotion={false}
      visible
      onReady={vi.fn()}
      onUnavailable={vi.fn()}
    />,
  );
  const wrapperStyle = html.match(/^<div\b[^>]*\bstyle="([^"]+)"/u)?.[1];

  // Fiber's DOM wrapper explicitly enables hit testing by default, even
  // inside an aria-hidden decoration. It needs the style on Canvas itself.
  expect(wrapperStyle?.split(";")).toContain("pointer-events:none");
});
