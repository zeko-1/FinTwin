export const TANK_WIDTH = 2.68;
export const TANK_DEPTH = 1.72;
export const TANK_BOTTOM = 0.48;
export const TANK_TOP = 2.7;
export const TANK_YAW = -Math.PI / 9.4;
export const TANK_CENTER = 1.8;
export const WATER_BASE = 0.53;
export const WATER_H = 2.01;

export const STAGE_WIDTH = 10.9;
export const STAGE_HEIGHT = 4.02;
export const CAMERA_POSITION = [0, 3.45, 10] as const;
export const CAMERA_TARGET_Y = 1.47;

export function tankSceneZoom(width: number, height: number) {
  return Math.min(width / STAGE_WIDTH, height / STAGE_HEIGHT);
}

export function tankCenters(rtl: boolean) {
  return {
    tested: rtl ? TANK_CENTER : -TANK_CENTER,
    alternative: rtl ? -TANK_CENTER : TANK_CENTER,
  };
}

export function reserveGuide(
  fill: number,
): [[number, number, number], [number, number, number]] {
  // The camera stays centered and each vessel turns by the same amount, so
  // this front-plane guide projects horizontally across both tank faces.
  const middle = (TANK_DEPTH / 2) * Math.sin(TANK_YAW);
  const z = (TANK_DEPTH / 2) * Math.cos(TANK_YAW) + 0.015;
  const halfSpan = TANK_CENTER + (TANK_WIDTH / 2) * Math.cos(TANK_YAW);
  const y = WATER_BASE + WATER_H * fill;
  return [
    [middle - halfSpan, y, z],
    [middle + halfSpan, y, z],
  ];
}
