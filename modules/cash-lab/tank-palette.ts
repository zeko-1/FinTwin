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
    floor: "#dedcd3",
    pedestal: "#a8aaa4",
    cap: "#e6e6dc",
    rim: "#748881",
    glass: "#d2ddd8",
    gleam: "#f3efe6",
    reserve: "#8b5a26",
    inlet: "#476b86",
    outlet: "#377766",
    tested: { color: "#476b86", highlight: "#9eb9c8" },
    alternative: { color: "#17443b", highlight: "#7ba996" },
  },
  dark: {
    floor: "#182622",
    pedestal: "#2f4039",
    cap: "#9cafa6",
    rim: "#a4bcb6",
    glass: "#aac0bc",
    gleam: "#eae9dd",
    reserve: "#d7a77c",
    inlet: "#688ea5",
    outlet: "#6a9f8e",
    tested: { color: "#476b86", highlight: "#a9c3d1" },
    alternative: { color: "#286454", highlight: "#9bc4af" },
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
