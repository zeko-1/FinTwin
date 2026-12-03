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

function lobe(projection: number): number {
  const positive = Math.max(0, projection);
  const square = positive * positive;
  return square * square * square;
}

function swell(angle: number, phase: number): number {
  return Math.sin(angle + phase) - Math.sin(phase);
}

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
  // Sculpt the silhouette with soft, uneven lobes and a narrower pocket
  // between the two on the left. The same field wraps around the mesh.
  const shoulder = lobe(-0.89 * x + 0.455 * y);
  const tail = lobe(-0.54 * x - 0.842 * y);
  const pool = lobe(0.88 * x - 0.475 * y);
  const pocket = lobe(-0.973 * x - 0.23 * y) ** 2;

  let px =
    x * (0.818 - 0.175 * y - 0.16 * y2) +
    0.25 * tip -
    0.265 * shoulder -
    0.165 * tail +
    0.135 * pool +
    0.16 * pocket;
  let py =
    0.975 * y +
    0.07 * y2 +
    0.055 * y2 * y +
    0.035 * shoulder -
    0.093 * tail +
    0.028 * pool;
  let pz =
    z * (0.696 - 0.105 * y - 0.12 * y2 + 0.045 * shoulder + 0.035 * pool);

  if (time !== 0 && Number.isFinite(time)) {
    const clock = ((time % CLOCK_SECONDS) / CLOCK_SECONDS) * TAU;
    const energy = 1 + 0.28 * Math.max(0, Math.min(1, listening));
    // The rounded edges trade volume out of phase. A softer current rolls
    // over the rest of the surface, including its front and back.
    const leftFlow = 0.093 * shoulder * swell(3 * clock, 0.35);
    const tailFlow = 0.075 * tail * swell(3 * clock, -1.5);
    const poolFlow = 0.1 * pool * swell(3 * clock, 3.12);
    const crown = 0.042 * tip * swell(2 * clock, 0.56);
    const current =
      0.022 * swell(4 * clock, -2.8 * y + 1.8 * x + 1.28 * z) +
      0.011 * swell(-5 * clock, 2 * y - 2.45 * x + 1.6 * z);
    px +=
      energy * (-leftFlow - 0.48 * tailFlow + poolFlow + crown + x * current);
    py +=
      energy *
      (0.56 * leftFlow - tailFlow - 0.42 * poolFlow + crown + y * current);
    pz += energy * z * (current + 0.34 * (leftFlow + tailFlow + poolFlow));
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
