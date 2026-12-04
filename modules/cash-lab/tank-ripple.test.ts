import { describe, expect, it } from "vitest";
import {
  createPointerRipple,
  pointerWaveHeight,
  removeSettledRipples,
  type TankRipple,
} from "./tank-ripple";

describe("Cash Lab pointer ripples", () => {
  it("makes a visible local crest that travels outward and then settles", () => {
    const ripples = [{ x: 0.25, z: -0.25, startedAt: 2 }];
    expect(pointerWaveHeight(ripples, 0.25, -0.25, 2, 1)).toBe(0);
    const initialCrest = pointerWaveHeight(ripples, 0.565, -0.25, 2.14, 1);
    const outwardCrest = pointerWaveHeight(ripples, 1.15, -0.25, 2.4, 1);
    expect(initialCrest).toBeGreaterThan(0.1);
    expect(outwardCrest).toBeGreaterThan(0.045);
    expect(outwardCrest).toBeLessThan(initialCrest);
    expect(pointerWaveHeight(ripples, 0.565, -0.25, 4, 1)).toBe(0);
  });

  it("keeps earlier waves as the pointer sweeps, ignoring jitter and bounding the queue", () => {
    const ripples: TankRipple[] = [];
    createPointerRipple(ripples, { x: 0, z: 0, startedAt: 0 });
    createPointerRipple(ripples, { x: 0.25, z: 0, startedAt: 0.04 });
    createPointerRipple(ripples, { x: 0.01, z: 0.01, startedAt: 0.15 });
    expect(ripples).toHaveLength(1);

    for (const n of [1, 2, 3]) {
      createPointerRipple(ripples, { x: n / 4, z: 0, startedAt: n * 0.15 });
    }
    expect(ripples.map(({ x }) => x)).toEqual([0.25, 0.5, 0.75]);
    removeSettledRipples(ripples, 2);
    expect(ripples).toHaveLength(0);
  });

  it("scales the response down in shallow water, even for overlapping ripples", () => {
    const ripples = [0.04, 0.1, 0.16].map((startedAt) => ({
      x: 0,
      z: 0,
      startedAt,
    }));
    expect(pointerWaveHeight(ripples, 0.2, 0, 0.24, 0)).toBe(0);
    const surface = Array.from({ length: 11 }, (_, i) =>
      Math.abs(pointerWaveHeight(ripples, i / 10, 0, 0.24, 0.025)),
    );
    expect(Math.max(...surface)).toBeLessThanOrEqual(0.008);
  });
});
