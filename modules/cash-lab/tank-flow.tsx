"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import {
  Color,
  CubicBezierCurve3,
  CurvePath,
  DoubleSide,
  LineCurve3,
  Matrix4,
  Quaternion,
  Vector3,
  type InstancedMesh,
} from "three";
import {
  TANK_CENTER,
  TANK_DEPTH,
  TANK_WIDTH,
  TANK_YAW,
} from "./tank-scene-layout";

const TUBE_RADIUS = 0.148;
const Y_AXIS = new Vector3(0, 1, 0);

function pipeLayout(inlet: boolean) {
  const outside = inlet ? 1 : -1;
  const out = new Vector3(
    outside * Math.cos(TANK_YAW),
    0,
    -outside * Math.sin(TANK_YAW),
  );
  const front = new Vector3(Math.sin(TANK_YAW), 0, Math.cos(TANK_YAW));
  // Land on the rotated outer pane, slightly toward its visible front edge.
  const socket = new Vector3(outside * TANK_CENTER, inlet ? 1.42 : 0.88, 0)
    .addScaledVector(out, TANK_WIDTH / 2)
    .addScaledVector(front, TANK_DEPTH * (inlet ? 0.1 : 0.28));
  const neck = socket.clone().addScaledVector(out, 0.46);
  const path = new CurvePath<Vector3>();
  const top = new Vector3(5.02, 3.2, 1.02);
  const foot = new Vector3(-4.94, 0.2, 0.91);

  if (inlet) {
    const bend = new Vector3(5.02, 2.07, 1.02);
    const shoulder = new Vector3(4.53, 1.58, 0.86);
    path.add(new LineCurve3(top, bend));
    path.add(
      new CubicBezierCurve3(
        bend,
        new Vector3(5.02, 1.77, 1.02),
        new Vector3(4.78, 1.58, 0.86),
        shoulder,
      ),
    );
    path.add(
      new CubicBezierCurve3(
        shoulder,
        new Vector3(4.16, 1.58, 0.86),
        neck.clone().addScaledVector(out, 0.35),
        neck,
      ),
    );
    path.add(new LineCurve3(neck, socket));
  } else {
    const shoulder = new Vector3(-4.46, 0.88, 0.82);
    path.add(new LineCurve3(socket, neck));
    path.add(
      new CubicBezierCurve3(
        neck,
        neck.clone().addScaledVector(out, 0.35),
        new Vector3(-4.04, 0.88, 0.82),
        shoulder,
      ),
    );
    path.add(
      new CubicBezierCurve3(
        shoulder,
        new Vector3(-4.81, 0.88, 0.82),
        new Vector3(-4.94, 0.54, 0.91),
        foot,
      ),
    );
  }

  return {
    path,
    socket: socket.clone().addScaledVector(out, 0.065),
    collarRotation: new Quaternion().setFromUnitVectors(Y_AXIS, out),
    endCollar: (inlet ? top : foot)
      .clone()
      .addScaledVector(Y_AXIS, inlet ? -0.13 : 0.035),
  };
}

export function FlowPipe({
  inlet,
  color,
  reducedMotion,
}: {
  inlet: boolean;
  color: string;
  reducedMotion: boolean;
}) {
  const { path, socket, collarRotation, endCollar } = useMemo(
    () => pipeLayout(inlet),
    [inlet],
  );
  const reflection = useMemo(
    () => new Color(color).lerp(new Color("#f6fbff"), 0.73),
    [color],
  );

  return (
    <group>
      <mesh renderOrder={1}>
        <tubeGeometry args={[path, 48, TUBE_RADIUS * 0.66, 9, false]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={0.28}
          depthWrite={false}
        />
      </mesh>
      <mesh renderOrder={3}>
        <tubeGeometry args={[path, 52, TUBE_RADIUS, 12, false]} />
        <meshPhysicalMaterial
          color={color}
          metalness={0.09}
          roughness={0.19}
          clearcoat={0.95}
          clearcoatRoughness={0.13}
          transparent
          opacity={0.43}
          depthWrite={false}
        />
      </mesh>
      <mesh renderOrder={4} position={[0, 0.044, 0.127]}>
        <tubeGeometry args={[path, 48, 0.012, 5, false]} />
        <meshBasicMaterial
          color={reflection}
          transparent
          opacity={0.58}
          depthWrite={false}
        />
      </mesh>
      <Collar
        position={socket}
        quaternion={collarRotation}
        color={reflection}
      />
      <Collar position={endCollar} color={reflection} />
      {!reducedMotion && <FlowPackets {...{ path, color: reflection }} />}
    </group>
  );
}

function Collar({
  position,
  quaternion,
  color,
}: {
  position: Vector3;
  quaternion?: Quaternion;
  color: Color;
}) {
  return (
    <mesh position={position} quaternion={quaternion}>
      <cylinderGeometry args={[0.181, 0.181, 0.125, 16, 1, true]} />
      <meshPhysicalMaterial
        color={color}
        metalness={0.42}
        roughness={0.24}
        clearcoat={0.83}
        side={DoubleSide}
      />
    </mesh>
  );
}

function FlowPackets({
  path,
  color,
}: {
  path: CurvePath<Vector3>;
  color: Color;
}) {
  const dots = useRef<InstancedMesh>(null);
  const progress = useRef(0);
  const sample = useMemo(
    () => ({
      points: path.getSpacedPoints(96),
      count: Math.max(4, Math.round(path.getLength() / 0.46)),
      speed: 0.82 / path.getLength(),
      matrix: new Matrix4(),
    }),
    [path],
  );

  useFrame((_, delta) => {
    if (!dots.current) return;
    const { points, count, speed, matrix } = sample;
    progress.current = (progress.current + Math.min(delta, 0.065) * speed) % 1;
    for (let i = 0; i < count; i++) {
      const phase = (progress.current + i / count) % 1;
      const offset = phase * (points.length - 1);
      const index = Math.min(points.length - 2, Math.floor(offset));
      const t = offset - index;
      const a = points[index];
      const b = points[index + 1];
      const scale = Math.min(1, phase * 22, (1 - phase) * 22);
      matrix
        .makeScale(scale, scale, scale)
        .setPosition(
          a.x + (b.x - a.x) * t,
          a.y + (b.y - a.y) * t,
          a.z + (b.z - a.z) * t,
        );
      dots.current.setMatrixAt(i, matrix);
    }
    dots.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={dots}
      args={[undefined, undefined, sample.count]}
      frustumCulled={false}
      renderOrder={2}
    >
      <sphereGeometry args={[0.034, 8, 6]} />
      <meshBasicMaterial
        color={color}
        transparent
        opacity={0.95}
        depthWrite={false}
        toneMapped={false}
      />
    </instancedMesh>
  );
}
