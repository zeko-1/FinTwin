import { OrthographicCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import {
  CAMERA_POSITION,
  CAMERA_TARGET_Y,
  reserveGuide,
  TANK_BOTTOM,
  TANK_DEPTH,
  TANK_TOP,
  TANK_WIDTH,
  TANK_YAW,
  tankCenters,
  tankSceneZoom,
  WATER_BASE,
  WATER_H,
} from "./tank-scene-layout";

const Y_AXIS = new Vector3(0, 1, 0);

function cameraFor(width: number, height: number) {
  const camera = new OrthographicCamera(
    -width / 2,
    width / 2,
    height / 2,
    -height / 2,
    0.1,
    35,
  );
  camera.position.set(...CAMERA_POSITION);
  camera.lookAt(0, CAMERA_TARGET_Y, 0);
  camera.zoom = tankSceneZoom(width, height);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  return camera;
}

describe("Cash Lab 3D framing", () => {
  it("shows the receding right and top panes at the same scale for both vessels", () => {
    const camera = cameraFor(1000, 400);
    const localFront = new Vector3(TANK_WIDTH / 2, TANK_TOP, TANK_DEPTH / 2);
    const localBack = localFront.clone();
    localBack.z *= -1;
    const vectors = Object.values(tankCenters(true)).map((center) => {
      const project = (point: Vector3) =>
        point
          .clone()
          .applyAxisAngle(Y_AXIS, TANK_YAW)
          .add(new Vector3(center, 0, 0))
          .project(camera);
      return project(localBack).sub(project(localFront));
    });
    expect(vectors[0].x).toBeGreaterThan(0.09);
    expect(vectors[0].y).toBeGreaterThan(0.08);
    expect(vectors[1].x).toBeCloseTo(vectors[0].x, 9);
    expect(vectors[1].y).toBeCloseTo(vectors[0].y, 9);
  });

  it("keeps the shared reserve guide horizontal and on the liquid's vertical scale", () => {
    const camera = cameraFor(1000, 400);
    const [start, end] = reserveGuide(0.47);
    expect(start[1]).toBeCloseTo(WATER_BASE + WATER_H * 0.47);
    expect(new Vector3(...start).project(camera).y).toBeCloseTo(
      new Vector3(...end).project(camera).y,
      9,
    );
    expect(WATER_BASE).toBeGreaterThan(TANK_BOTTOM);
    expect(WATER_BASE + WATER_H + 0.09).toBeLessThan(TANK_TOP);
    expect(tankCenters(true).tested).toBeGreaterThan(
      tankCenters(true).alternative,
    );
    expect(tankCenters(false).tested).toBeLessThan(
      tankCenters(false).alternative,
    );
  });

  it("projects a front face slightly wider than tall, as in the reference", () => {
    const width = 1000;
    const height = 400;
    const camera = cameraFor(width, height);
    const project = (x: number, y: number) =>
      new Vector3(x, y, TANK_DEPTH / 2)
        .applyAxisAngle(Y_AXIS, TANK_YAW)
        .project(camera);
    const bottom = project(-TANK_WIDTH / 2, TANK_BOTTOM);
    const frontWidth =
      (project(TANK_WIDTH / 2, TANK_BOTTOM).x - bottom.x) * width;
    const frontHeight =
      (project(-TANK_WIDTH / 2, TANK_TOP).y - bottom.y) * height;
    expect(frontWidth / frontHeight).toBeGreaterThan(1.12);
    expect(frontWidth / frontHeight).toBeLessThan(1.22);
  });

  it.each([
    [660, 256],
    [1000, 400],
    [1130, 452],
  ])("keeps the pipes and platform in the %ix%i stage", (width, height) => {
    const camera = cameraFor(width, height);
    for (const extremum of [
      [-5.31, 0.05, 1.85],
      [5.31, 0.05, 1.85],
      [5.22, 3.4, 0.05],
      [-5.12, 0.08, 0.4],
    ]) {
      const projected = new Vector3().fromArray(extremum).project(camera);
      expect(Math.abs(projected.x)).toBeLessThan(1);
      expect(Math.abs(projected.y)).toBeLessThan(1);
    }
  });
});
