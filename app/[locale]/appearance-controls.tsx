"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { trackGlassHighlights } from "./glass-motion";

type Props = {
  frostLabel: string;
  darkLabel: string;
  lightLabel: string;
};

export function AppearanceControls({
  frostLabel,
  darkLabel,
  lightLabel,
}: Props) {
  const [dark, setDark] = useState(false);
  const [frost, setFrost] = useState(35);
  useEffect(trackGlassHighlights, []);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.ftTheme = dark ? "dark" : "light";
    return () => {
      delete root.dataset.ftTheme;
    };
  }, [dark]);

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--ft-frost", String(frost / 100));
    return () => {
      root.style.removeProperty("--ft-frost");
    };
  }, [frost]);

  return (
    <div className="ft-appearance">
      <svg
        className="ft-filter"
        width="0"
        height="0"
        aria-hidden="true"
        focusable="false"
      >
        <filter
          id="ft-chrome-liquid"
          x="0"
          y="0"
          width="100%"
          height="100%"
          colorInterpolationFilters="sRGB"
        >
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.006 0.01"
            numOctaves={2}
            seed={11}
            result="noise"
          />
          <feGaussianBlur in="noise" stdDeviation={2.5} result="soft-noise" />
          <feDisplacementMap
            in="SourceGraphic"
            in2="soft-noise"
            scale={14 + (100 - frost) * 0.46}
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </svg>
      <label
        className="ft-shell-control ft-frost-control ft-glass"
        style={{ "--ft-frost-position": `${frost}%` } as CSSProperties}
        title={frostLabel}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 3s6 6.4 6 11a6 6 0 0 1-12 0c0-4.6 6-11 6-11z" />
          <path d="M9.5 14.5A2.5 2.5 0 0 0 12 17" />
        </svg>
        <span className="sr-only">{frostLabel}</span>
        <input
          type="range"
          min={0}
          max={100}
          value={frost}
          aria-valuetext={`${frost}%`}
          onChange={(event) => setFrost(event.currentTarget.valueAsNumber)}
        />
      </label>
      <button
        className="ft-shell-control ft-theme-control ft-glass"
        type="button"
        aria-label={dark ? lightLabel : darkLabel}
        title={dark ? lightLabel : darkLabel}
        onClick={() => setDark((current) => !current)}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          {dark ? (
            <path d="M12 2v2m0 16v2m10-10h-2M4 12H2m17.1-7.1-1.4 1.4M6.3 17.7l-1.4 1.4m14.2 0-1.4-1.4M6.3 6.3 4.9 4.9M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0z" />
          ) : (
            <path d="M20.7 14.3A8.5 8.5 0 0 1 9.7 3.3a8.5 8.5 0 1 0 11 11z" />
          )}
        </svg>
      </button>
    </div>
  );
}
