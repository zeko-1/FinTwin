export type FinRipple = {
  x: number;
  y: number;
  z: number;
  age: number;
  strength: number;
};

type Point = { x: number; y: number; z: number };

export const FIN_RIPPLE_SECONDS = 1.25;

const CLOCK_SECONDS = 12;
const TAU = 2 * Math.PI;

/** Deform a unit-sphere point into Fin's model space without making a vertex object. */
export function sampleFinDroplet(
  x: number,
  y: number,
  z: number,
  time: number,
  listening: number,
  ripple: FinRipple | null,
  target: Point,
): void {
  const y2 = y * y;
  const upper = Math.max(0, y);
  const tip = upper * upper * upper;
  const lower = (y + 0.43) * 2;
  const belly = Math.max(0, 1 - lower * lower);
  const x2 = x * x;
  const z2 = z * z;
  const lobes = belly * (0.022 * (x2 - z2) + 0.016 * x * (x2 - 3 * z2));

  let px = x * (0.87 - 0.24 * y - 0.15 * y2 + lobes) + 0.19 * tip;
  let py = y + 0.115 * y2 + 0.035 * y2 * y;
  let pz = z * (0.691 - 0.12 * y - 0.13 * y2 + 0.58 * lobes);

  if (time !== 0 && Number.isFinite(time)) {
    const clock = ((time % CLOCK_SECONDS) / CLOCK_SECONDS) * TAU;
    const first = -3.7 * y + 1.5 * x + 1.15 * z;
    const second = 1.55 * y - 2.4 * x + 2.1 * z;
    const audible = Math.max(0, Math.min(1, listening));
    // Two moving directions change the silhouette instead of translating it.
    // Subtract their resting samples so time zero is the same still pose.
    const current =
      (0.022 + audible * 0.009) *
        (Math.sin(first + 3 * clock) - Math.sin(first)) +
      0.009 * (Math.sin(second - 5 * clock) - Math.sin(second));
    px = px * (1 + current) + 0.026 * tip * Math.sin(2 * clock);
    py += 0.025 * y * Math.sin(3 * clock) + 0.32 * y * current;
    pz *= 1 + current * 0.86;
  }

  if (ripple && ripple.age >= 0 && ripple.age < FIN_RIPPLE_SECONDS) {
    const age = ripple.age;
    const dx = x - ripple.x;
    const dy = y - ripple.y;
    const dz = z - ripple.z;
    const distanceSquared = dx * dx + dy * dy + dz * dz;
    const radius = 0.07 + 0.7 * age;
    const reach = radius + 0.27;
    if (distanceSquared < reach * reach) {
      const distance = Math.sqrt(distanceSquared);
      const crest = (distance - radius) / 0.11;
      const wake = (distance - radius + 0.12) / 0.09;
      const dimple = 0.052 * Math.exp(-distanceSquared / 0.026 - age * 7);
      const ramp = Math.min(1, age / 0.085);
      const decay =
        Math.exp(-age * 2.3) * Math.min(1, (FIN_RIPPLE_SECONDS - age) * 5);
      const ring =
        ramp *
        decay *
        (0.048 * Math.exp(-crest * crest) - 0.018 * Math.exp(-wake * wake));
      // Fade the ring to zero before leaving its support to avoid a mesh seam.
      const edge = Math.min(1, (reach - distance) * 15);
      const displacement =
        (ring - dimple) * edge * Math.max(0, Math.min(1, ripple.strength));
      px += x * displacement;
      py += y * displacement;
      pz += z * displacement;
    }
  }

  target.x = px;
  target.y = py;
  target.z = pz;
}
