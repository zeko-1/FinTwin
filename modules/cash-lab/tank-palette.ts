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
    floor: "#c2ddf4",
    pedestal: "#91b5d6",
    cap: "#dbf2ff",
    rim: "#5891bb",
    glass: "#a9d9f7",
    gleam: "#f4fcff",
    reserve: "#6552a2",
    inlet: "#397eb4",
    outlet: "#35978f",
    tested: { color: "#247cd6", highlight: "#7cc8fa" },
    alternative: { color: "#129789", highlight: "#76dec8" },
  },
  dark: {
    floor: "#1b3553",
    pedestal: "#254969",
    cap: "#72a9d0",
    rim: "#accfeb",
    glass: "#7bb7e9",
    gleam: "#d9f7ff",
    reserve: "#d8c7ff",
    inlet: "#6ba9e5",
    outlet: "#65bfb3",
    tested: { color: "#348ce0", highlight: "#94d4ff" },
    alternative: { color: "#198c83", highlight: "#8be9d9" },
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
