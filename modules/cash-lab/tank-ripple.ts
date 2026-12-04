export type TankRipple = { x: number; z: number; startedAt: number };

const LIFETIME = 1.45;
const SPEED = 2.25;
const MAX_RIPPLES = 3;

export function removeSettledRipples(ripples: TankRipple[], time: number) {
  while (ripples.length && time - ripples[0].startedAt >= LIFETIME)
    ripples.shift();
}

export function createPointerRipple(ripples: TankRipple[], origin: TankRipple) {
  const previous = ripples.at(-1);
  if (previous) {
    const gap = origin.startedAt - previous.startedAt;
    // Let wave fronts travel while the mouse is moving instead of resetting
    // the surface each frame or reacting to tiny pointer jitter.
    if (
      gap < 0.13 ||
      (gap < 0.5 &&
        Math.hypot(origin.x - previous.x, origin.z - previous.z) < 0.09)
    )
      return;
  }
  removeSettledRipples(ripples, origin.startedAt);
  if (ripples.length === MAX_RIPPLES) ripples.shift();
  ripples.push(origin);
}

export function pointerWaveHeight(
  ripples: readonly TankRipple[],
  x: number,
  z: number,
  time: number,
  waterDepth: number,
) {
  const amplitude = Math.min(0.18, waterDepth * 0.32);
  let sum = 0;
  for (const ripple of ripples) {
    const age = time - ripple.startedAt;
    if (age < 0 || age >= LIFETIME) continue;
    const distance = Math.hypot(x - ripple.x, z - ripple.z);
    const front = distance - age * SPEED;
    const envelope = Math.exp(
      -2.15 * age - 0.4 * distance - 4.1 * front * front,
    );
    const ramp = Math.min(1, age / 0.043, (LIFETIME - age) / 0.22);
    sum += Math.cos(front * 11.5) * envelope * ramp;
  }
  return amplitude * Math.max(-1, Math.min(1, sum));
}
