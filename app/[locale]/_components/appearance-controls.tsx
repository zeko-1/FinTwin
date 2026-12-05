"use client";

import { useState } from "react";

type Props = {
  initialDark: boolean;
  darkLabel: string;
  lightLabel: string;
};

export function AppearanceControls({
  initialDark,
  darkLabel,
  lightLabel,
}: Props) {
  const [dark, setDark] = useState(initialDark);

  function toggleTheme() {
    const next = dark ? "light" : "dark";
    document.documentElement.dataset.ftTheme = next;
    document.cookie = `ft-workspace-theme=${next}; Path=/; Max-Age=31536000; SameSite=Lax`;
    setDark(!dark);
  }

  return (
    <div className="ft-appearance">
      <button
        className="ft-shell-control ft-theme-control ft-glass"
        type="button"
        aria-label={dark ? lightLabel : darkLabel}
        title={dark ? lightLabel : darkLabel}
        onClick={toggleTheme}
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
