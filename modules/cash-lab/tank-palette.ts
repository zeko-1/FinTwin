type VesselColors = {
  floor: string;
  pedestal: string;
  cap: string;
  rim: string;
  glass: string;
  gleam: string;
  reserve: string;
  inlet: string;
  outlet: string;
  tested: { color: string; highlight: string };
  alternative: { color: string; highlight: string };
};

export const tankPalette = {
  light: {
    floor: "#d0e1d7",
    pedestal: "#4b625b",
    cap: "#849b92",
    rim: "#b5c9c2",
    glass: "#abc7be",
    gleam: "#eef9f6",
    reserve: "#ffc225",
    inlet: "#35deff",
    outlet: "#ff9a47",
    tested: { color: "#d7374d", highlight: "#ff957f" },
    alternative: { color: "#00a7c2", highlight: "#67edff" },
  },
  dark: {
    floor: "#263d33",
    pedestal: "#263b34",
    cap: "#4d675d",
    rim: "#b9cbc5",
    glass: "#9cbbb2",
    gleam: "#eef9f6",
    reserve: "#ffc225",
    inlet: "#35deff",
    outlet: "#ff9a47",
    tested: { color: "#d7374d", highlight: "#ff957f" },
    alternative: { color: "#00a7c2", highlight: "#67edff" },
  },
} as const satisfies Record<"light" | "dark", VesselColors>;

export type TankPalette = VesselColors;
type Appearance = keyof typeof tankPalette;

export function readTankAppearance(): Appearance {
  return document.documentElement.dataset.ftTheme === "dark" ? "dark" : "light";
}

export function initialTankAppearance(): Appearance {
  return "light";
}

export function observeTankAppearance(notify: () => void) {
  const observer = new MutationObserver(notify);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-ft-theme"],
  });
  return () => observer.disconnect();
}
