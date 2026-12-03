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

function lobe(x: number, y: number, direction: number, focus: number): number {
  const projection = x * Math.cos(direction) + y * Math.sin(direction);
  return Math.exp(focus * (projection - 1));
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
  const clock = Number.isFinite(time)
    ? ((time % CLOCK_SECONDS) / CLOCK_SECONDS) * TAU
    : 0;
  const energy = 1 + 0.2 * Math.max(0, Math.min(1, listening));
  const rim = Math.min(1, x * x + y * y);
  const turn = -0.2 * rim;
  const cosine = Math.sqrt(1 - turn * turn);
  const side = x * cosine - y * turn;
  const height = x * turn + y * cosine;
  const inverseLength = rim > 0 ? 1 / Math.sqrt(rim) : 0;
  const horizontal = side * inverseLength;
  const vertical = height * inverseLength;

  // The crown, shoulder, and two pooled edges move their angular centers, not
  // just their amplitude. Valleys follow beside them to keep a changing outline.
  const crownTravel = energy * 0.13 * swell(2 * clock, 0.3);
  const shoulderTravel = energy * 0.15 * swell(3 * clock, -0.15);
  const tailTravel = energy * 0.16 * swell(3 * clock, 2.87);
  const poolTravel = energy * 0.16 * swell(3 * clock, -0.62);
  const crown =
    lobe(horizontal, vertical, 1.28 + crownTravel, 7.5) *
    (0.34 + energy * 0.075 * swell(2 * clock, -0.35));
  const shoulder =
    lobe(horizontal, vertical, 3.07 + shoulderTravel, 8.2) *
    (0.29 + energy * 0.145 * swell(3 * clock, 0.2));
  const tail =
    lobe(horizontal, vertical, -2.0 + tailTravel, 17) *
    (0.34 + energy * 0.135 * swell(3 * clock, 2.9));
  const pool =
    lobe(horizontal, vertical, -0.68 + poolTravel, 7) *
    (0.34 + energy * 0.15 * swell(3 * clock, -0.45));
  const notch =
    0.215 *
      lobe(
        horizontal,
        vertical,
        -2.57 + (shoulderTravel + tailTravel) * 0.4,
        36,
      ) +
    0.165 *
      lobe(horizontal, vertical, -1.53 + (tailTravel + poolTravel) * 0.35, 29) +
    0.175 * lobe(horizontal, vertical, -0.08 + poolTravel * 0.6, 19);
  const radius = 0.79 + crown + shoulder + tail + pool - notch;

  // Fade the angular field toward the front/back poles. The continuous radial
  // map preserves the order around each section and leaves a deep, round face.
  const body = 0.84 + rim * (radius - 0.84);
  const front =
    energy *
    (0.028 * swell(4 * clock, 2.2 * x - 2.7 * y + 1.3 * z) +
      0.014 * swell(-5 * clock, 1.9 * y + 1.5 * z - 2.2 * x));
  let px = side * body + 0.035;
  let py = height * body + 0.01;
  let pz = z * (0.695 + 0.085 * rim * (radius - 0.84) + front);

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
