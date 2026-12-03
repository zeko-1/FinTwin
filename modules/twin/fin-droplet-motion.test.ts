import { describe, expect, it } from "vitest";
import {
  FIN_RIPPLE_SECONDS,
  sampleFinDroplet,
  type FinRipple,
} from "./fin-droplet-motion";

type Direction = readonly [number, number, number];

function point(
  direction: Direction,
  time = 0,
  listening = 0,
  ripple: FinRipple | null = null,
) {
  const target = { x: 0, y: 0, z: 0 };
  sampleFinDroplet(...direction, time, listening, ripple, target);
  return target;
}

function alongFront(distance: number): Direction {
  const z = 1 - (distance * distance) / 2;
  return [Math.sqrt(1 - z * z), 0, z];
}

const frontHit = { x: 0, y: 0, z: 1, strength: 1 };

function signedRipple(distance: number, age: number) {
  const at = alongFront(distance);
  const calm = point(at, 0.75);
  const active = point(at, 0.75, 0, { ...frontHit, age });
  return (active.x - calm.x) * at[0] + (active.z - calm.z) * at[2];
}

describe("Fin water droplet deformation", () => {
  it("builds a genuinely deep body that widens below the face and bends to the right at its tip", () => {
    expect(point([0, 1, 0])).toEqual({ x: 0.19, y: 1.15, z: 0 });
    expect(point([0, -1, 0]).y).toBeCloseTo(-0.92);
    const radius = Math.sqrt(1 - 0.36 ** 2);
    expect(point([radius, -0.36, 0]).x).toBeGreaterThan(0.86);
    expect(point([radius, 0.36, 0]).x).toBeLessThan(0.78);
    const front = point([0, 0, 1]);
    const back = point([0, 0, -1]);
    expect(front.z).toBeGreaterThan(0.65);
    expect(back.z).toBeLessThan(-0.65);
    expect(front.z).toBeLessThan(point([1, 0, 0]).x);
  });

  it("leaves a deterministic static pose at time zero while idle motion changes the silhouette", () => {
    const a = [0.8, -0.48, 0.36] as const;
    const b = [-0.6, 0, 0.8] as const;
    const width = (time: number) => point(a, time).x - point(b, time).x;
    expect(point(a, 0, 1)).toEqual(point(a));
    expect(Math.abs(width(0.95) - width(0))).toBeGreaterThan(0.012);
    expect(point(a, 0.95, 1)).not.toEqual(point(a, 0.95, 0));
    expect(point(a, 15.125, 1)).toEqual(point(a, 3.125, 1));
  });

  it("dents at the hit, sends a smaller crest outward, and decays without moving the opposite face", () => {
    expect(signedRipple(0, 0)).toBeLessThan(-0.045);
    expect(signedRipple(0.168, 0.14)).toBeGreaterThan(0.018);
    expect(signedRipple(0.476, 0.14)).toBe(0);
    const laterCrest = signedRipple(0.476, 0.58);
    expect(laterCrest).toBeGreaterThan(0.008);
    expect(laterCrest).toBeLessThan(signedRipple(0.168, 0.14));
    expect(Math.abs(signedRipple(0.168, 0.58))).toBeLessThan(0.002);
    expect(signedRipple(2, 0.58)).toBe(0);
    expect(signedRipple(0.7, FIN_RIPPLE_SECONDS)).toBe(0);
  });

  it("writes reusable model coordinates and remains bounded even after very long playback", () => {
    let maxX = 0;
    let minY = Infinity;
    let maxY = -Infinity;
    let maxZ = 0;
    const target = { x: NaN, y: NaN, z: NaN };
    for (const time of [0, 0.14, 0.95, 3.125, 1e10, Number.MAX_VALUE]) {
      for (let latitude = 0; latitude <= 16; latitude++) {
        const y = (2 * latitude) / 16 - 1;
        const radius = Math.sqrt(1 - y * y);
        for (let longitude = 0; longitude < 24; longitude++) {
          const angle = (longitude / 24) * Math.PI * 2;
          const x = radius * Math.cos(angle);
          const z = radius * Math.sin(angle);
          sampleFinDroplet(
            x,
            y,
            z,
            time,
            1,
            { ...frontHit, age: 0.18 },
            target,
          );
          maxX = Math.max(maxX, Math.abs(target.x));
          minY = Math.min(minY, target.y);
          maxY = Math.max(maxY, target.y);
          maxZ = Math.max(maxZ, Math.abs(target.z));
        }
      }
    }
    expect(maxX).toBeLessThan(1.06);
    expect(minY).toBeGreaterThan(-1.05);
    expect(maxY).toBeLessThan(1.28);
    expect(maxZ).toBeLessThan(0.8);
  });
});
