import { afterEach, describe, expect, it, vi } from "vitest";
import {
  initialTankAppearance,
  observeTankAppearance,
  readTankAppearance,
  tankPalette,
} from "./tank-palette";

afterEach(() => vi.unstubAllGlobals());

describe("Cash Lab scene appearance", () => {
  it("uses the light palette on first paint and follows the shell's explicit theme", () => {
    const dataset: Record<string, string> = {};
    vi.stubGlobal("document", { documentElement: { dataset } });
    expect(tankPalette[initialTankAppearance()]).toBe(tankPalette.light);
    expect(readTankAppearance()).toBe("light");
    dataset.ftTheme = "dark";
    expect(tankPalette[readTankAppearance()]).toBe(tankPalette.dark);
    dataset.ftTheme = "light";
    expect(readTankAppearance()).toBe("light");
  });

  it("changes the scene materials without changing the neon comparison cues", () => {
    const { light, dark } = tankPalette;
    for (const material of ["floor", "pedestal", "cap", "glass"] as const) {
      expect(light[material]).not.toBe(dark[material]);
    }
    for (const cue of [
      "tested",
      "alternative",
      "inlet",
      "outlet",
      "reserve",
    ] as const) {
      expect(light[cue]).toEqual(dark[cue]);
    }
  });

  it("subscribes to the shell theme attribute and disconnects when the scene unmounts", () => {
    const root = { dataset: { ftTheme: "dark" } };
    const observe = vi.fn();
    const disconnect = vi.fn();
    let onChange: () => void = () => {};
    vi.stubGlobal("document", { documentElement: root });
    vi.stubGlobal(
      "MutationObserver",
      class {
        observe = observe;
        disconnect = disconnect;
        constructor(callback: () => void) {
          onChange = callback;
        }
      },
    );
    const changes: string[] = [];
    const stop = observeTankAppearance(() =>
      changes.push(readTankAppearance()),
    );
    expect(observe).toHaveBeenCalledExactlyOnceWith(root, {
      attributes: true,
      attributeFilter: ["data-ft-theme"],
    });
    onChange();
    root.dataset.ftTheme = "light";
    onChange();
    expect(changes).toEqual(["dark", "light"]);
    stop();
    expect(disconnect).toHaveBeenCalledOnce();
  });
});
