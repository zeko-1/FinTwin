import { describe, expect, it } from "vitest";
import {
  Euler,
  PerspectiveCamera,
  Quaternion,
  SphereGeometry,
  Vector3,
} from "three";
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

function onRing(y: number, angle: number): Direction {
  const radius = Math.sqrt(1 - y * y);
  return [radius * Math.cos(angle), y, radius * Math.sin(angle)];
}

type ModelPoint = ReturnType<typeof point>;

function distance(a: ModelPoint, b: ModelPoint) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function sectionAsymmetry(y: number) {
  // Opposite points on any centrally symmetric section share a midpoint.
  // Differences here can't be explained by shifting/tilting the entire body.
  const centers = [0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4].map(
    (angle) => {
      const a = point(onRing(y, angle));
      const b = point(onRing(y, angle + Math.PI));
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 };
    },
  );
  return Math.max(
    ...centers.flatMap((a) => centers.map((b) => distance(a, b))),
  );
}

const frontHit = { x: 0, y: 0, z: 1, strength: 1 };

// Project the same mesh with the scene camera. Measure outline travel as a
// fraction of the slot width so the check applies on different screen sizes.
const ART_ASPECT = 104 / 86;
const cycle = Array.from({ length: 97 }, (_, index) => index / 8);
const projectionCamera = new PerspectiveCamera(36, ART_ASPECT, 0.1, 20);
projectionCamera.position.set(0, 0.11, 4.18);
projectionCamera.lookAt(0, 0, 0);
projectionCamera.updateMatrixWorld();
const directions = new SphereGeometry(1, 44, 32).getAttribute("position");
const spokes = Array.from({ length: 16 }, (_, index) => {
  const angle = (index * Math.PI) / 8;
  return [Math.cos(angle), Math.sin(angle) / ART_ASPECT];
});

function projectOutline(
  time: number,
  {
    poseTime = 0,
    listening = 0,
    ripple = null,
  }: { poseTime?: number; listening?: number; ripple?: FinRipple | null } = {},
) {
  const pose = new Quaternion().setFromEuler(
    new Euler(
      0,
      -0.13 + Math.sin(poseTime * 0.91) * 0.076,
      Math.sin(poseTime * 1.2) * 0.023,
    ),
  );
  const vertex = new Vector3();
  const outline = spokes.map(() => -Infinity);
  let maxClipCoordinate = 0;
  for (let i = 0; i < directions.count; i++) {
    sampleFinDroplet(
      directions.getX(i),
      directions.getY(i),
      directions.getZ(i),
      time,
      listening,
      ripple,
      vertex,
    );
    vertex.applyQuaternion(pose);
    vertex.y += Math.sin(poseTime * 1.52) * 0.032;
    vertex.project(projectionCamera);
    maxClipCoordinate = Math.max(
      maxClipCoordinate,
      Math.abs(vertex.x),
      Math.abs(vertex.y),
    );
    for (let spoke = 0; spoke < spokes.length; spoke++) {
      const [x, y] = spokes[spoke];
      outline[spoke] = Math.max(outline[spoke], vertex.x * x + vertex.y * y);
    }
  }
  return { outline, maxClipCoordinate };
}

function signedRipple(distance: number, age: number) {
  const at = alongFront(distance);
  const calm = point(at, 0.75);
  const active = point(at, 0.75, 0, { ...frontHit, age });
  return (active.x - calm.x) * at[0] + (active.z - calm.z) * at[2];
}

describe("Fin water droplet deformation", () => {
  it("builds a genuinely deep body that widens below the face and bends to the right at its tip", () => {
    const tip = point([0, 1, 0]);
    expect(tip.x).toBeGreaterThan(0.1);
    expect(tip.y).toBeGreaterThan(1.06);
    const bottom = point([0, -1, 0]);
    expect(bottom.y).toBeLessThan(-0.88);
    const width = (height: number) =>
      point(onRing(height, 0)).x - point(onRing(height, Math.PI)).x;
    expect(width(-0.36)).toBeGreaterThan(width(0.56) * 1.12);
    const front = point([0, 0, 1]);
    const back = point([0, 0, -1]);
    expect(front.z).toBeGreaterThan(0.65);
    expect(back.z).toBeLessThan(-0.65);
    expect(front.z).toBeLessThan(point([1, 0, 0]).x);
  });

  it("visibly changes the perimeter through a full idle cycle without camera or group motion", () => {
    const resting = projectOutline(0).outline;
    const frames = cycle.map((time) => projectOutline(time).outline);
    const ranges = resting.map((_, spoke) => {
      const values = frames.map((frame) => frame[spoke]);
      return (Math.max(...values) - Math.min(...values)) / 2;
    });
    const meanRange =
      ranges.reduce((total, range) => total + range, 0) / ranges.length;
    const concurrent = Math.max(
      ...frames.map((frame) => {
        const shifts = frame.map((value, spoke) => value - resting[spoke]);
        return Math.min(-Math.min(...shifts), Math.max(...shifts)) / 2;
      }),
    );
    // The previous animation traveled about 5% on average and 8% at its peak.
    expect(meanRange).toBeGreaterThan(0.06);
    expect(Math.max(...ranges)).toBeGreaterThan(0.09);
    expect(concurrent).toBeGreaterThan(0.045);
  });

  it("fits the whole projected volume during a full cycle, even when listening with an active ripple", () => {
    const furthest = Math.max(
      ...cycle.flatMap((time) => [
        projectOutline(time, { poseTime: time }).maxClipCoordinate,
        projectOutline(time, {
          poseTime: time,
          listening: 1,
          ripple: { ...frontHit, age: 0.14 },
        }).maxClipCoordinate,
      ]),
    );
    expect(furthest).toBeLessThan(0.995);
  });

  it("has an irregular shoulder and belly even when its body is at rest", () => {
    expect(
      Math.max(...[0.33, 0.48, 0.62].map(sectionAsymmetry)),
    ).toBeGreaterThan(0.025);
    expect(
      Math.max(...[-0.24, -0.42, -0.56].map(sectionAsymmetry)),
    ).toBeGreaterThan(0.032);
  });

  it("simultaneously stretches and contracts different local surface regions while idle without a pointer", () => {
    const patches = [
      [onRing(0.46, Math.PI), onRing(0.61, Math.PI)],
      [onRing(0.37, 0), onRing(0.57, 0)],
      [onRing(-0.54, 0), onRing(-0.31, 0)],
      [onRing(-0.47, Math.PI), onRing(-0.24, Math.PI)],
      [onRing(-0.55, Math.PI / 2), onRing(-0.22, Math.PI / 2)],
      [onRing(-0.55, -Math.PI / 2), onRing(-0.22, -Math.PI / 2)],
    ] as const;
    const resting = patches.map(([a, b]) => distance(point(a), point(b)));
    const changes = [0.18, 0.45, 0.75, 1.1, 1.4, 2, 2.45].map((time) =>
      patches.map(
        ([a, b], i) =>
          distance(point(a, time), point(b, time)) / resting[i] - 1,
      ),
    );
    const concurrentMotion = changes.map((frame) =>
      Math.min(-Math.min(...frame), Math.max(...frame)),
    );
    expect(Math.max(...concurrentMotion)).toBeGreaterThan(0.012);
    const earlySpread = changes
      .slice(0, 3)
      .map((frame) => Math.max(...frame) - Math.min(...frame));
    expect(Math.max(...earlySpread)).toBeGreaterThan(0.05);
  });

  it("leaves the reduced-motion input in a deterministic still pose without affecting the idle/listening animation", () => {
    const a = [0.8, -0.48, 0.36] as const;
    const b = [-0.6, 0, 0.8] as const;
    const width = (time: number) => point(a, time).x - point(b, time).x;
    for (const direction of [a, b, onRing(0.5, 0), onRing(-0.5, Math.PI)]) {
      const still = point(direction, 0, 0, null);
      for (const listening of [0, 0.5, 1])
        expect(point(direction, 0, listening, null)).toEqual(still);
    }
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
    expect(Math.max(maxX, -minY, maxY, maxZ)).toBeLessThan(1.45);
  });
});
