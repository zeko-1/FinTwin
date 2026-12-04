"use client";

import { useFrame } from "@react-three/fiber";
import { useCallback, useLayoutEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  Color,
  CubicBezierCurve3,
  CurvePath,
  LineCurve3,
  Matrix4,
  Quaternion,
  Vector2,
  Vector3,
  type InstancedMesh,
} from "three";
import {
  TANK_CENTER,
  TANK_DEPTH,
  TANK_WIDTH,
  TANK_YAW,
} from "./tank-scene-layout";

const TUBE_RADIUS = 0.149;
const Y_AXIS = new Vector3(0, 1, 0);
const ELBOW = 0.5523;

function pipeLayout(inlet: boolean) {
  const outside = inlet ? 1 : -1;
  const out = new Vector3(
    outside * Math.cos(TANK_YAW),
    0,
    -outside * Math.sin(TANK_YAW),
  );
  const front = new Vector3(Math.sin(TANK_YAW), 0, Math.cos(TANK_YAW));
  const face = new Vector3(outside * TANK_CENTER, inlet ? 1.44 : 0.91, 0)
    .addScaledVector(out, TANK_WIDTH / 2)
    .addScaledVector(front, TANK_DEPTH * (inlet ? 0.13 : 0.35));
  const socket = face.clone().addScaledVector(out, -0.018);
  const neck = face.clone().addScaledVector(out, 0.29);
  const path = new CurvePath<Vector3>();
  const straight = (a: Vector3, b: Vector3) => path.add(new LineCurve3(a, b));
  const elbow = (a: Vector3, b: Vector3, c: Vector3, d: Vector3) =>
    path.add(new CubicBezierCurve3(a, b, c, d));
  let fitting: Vector3;
  let fittingRotation: Quaternion;

  if (inlet) {
    const top = new Vector3(5.07, 3.29, 1);
    const bend = new Vector3(5.07, 2.51, 1);
    const upper = new Vector3(4.68, 2.12, 1);
    const lower = new Vector3(4.1, 2.12, 1);
    const drop = new Vector3(3.75, 1.77, 1);
    straight(top, bend);
    elbow(
      bend,
      bend.clone().addScaledVector(Y_AXIS, -0.39 * ELBOW),
      upper.clone().add(new Vector3(0.39 * ELBOW, 0, 0)),
      upper,
    );
    straight(upper, lower);
    elbow(
      lower,
      lower.clone().add(new Vector3(-0.35 * ELBOW, 0, 0)),
      drop.clone().addScaledVector(Y_AXIS, 0.35 * ELBOW),
      drop,
    );
    elbow(
      drop,
      drop.clone().addScaledVector(Y_AXIS, -0.24),
      neck.clone().addScaledVector(out, 0.27),
      neck,
    );
    straight(neck, socket);
    fitting = new Vector3(4.35, 2.12, 1);
    fittingRotation = new Quaternion().setFromUnitVectors(
      Y_AXIS,
      new Vector3(1, 0, 0),
    );
  } else {
    const firstBend = new Vector3(-3.92, 0.69, 0.72);
    const lower = new Vector3(-4.19, 0.44, 0.88);
    const far = new Vector3(-4.64, 0.44, 0.88);
    const foot = new Vector3(-4.98, 0.1, 0.88);
    straight(socket, neck);
    elbow(
      neck,
      neck.clone().addScaledVector(out, 0.32),
      firstBend.clone().addScaledVector(Y_AXIS, 0.18),
      firstBend,
    );
    elbow(
      firstBend,
      firstBend.clone().addScaledVector(Y_AXIS, -0.16),
      lower.clone().add(new Vector3(0.18, 0, 0)),
      lower,
    );
    straight(lower, far);
    elbow(
      far,
      far.clone().add(new Vector3(-0.34 * ELBOW, 0, 0)),
      foot.clone().addScaledVector(Y_AXIS, 0.34 * ELBOW),
      foot,
    );
    straight(foot, new Vector3(foot.x, 0.025, foot.z));
    fitting = new Vector3(foot.x, 0.087, foot.z);
    fittingRotation = new Quaternion();
  }

  return {
    path,
    socket: face.clone().addScaledVector(out, 0.066),
    collarRotation: new Quaternion().setFromUnitVectors(Y_AXIS, out),
    fitting,
    fittingRotation,
  };
}

const tubeVertex = /* glsl */ `
  varying vec3 normalView;
  varying float alongTube;
  void main() {
    alongTube = uv.x;
    normalView = normalMatrix * normal;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const tubeFragment = /* glsl */ `
  uniform vec3 tint;
  uniform vec3 gleam;
  uniform float layer;
  uniform float fadeIn;
  varying vec3 normalView;
  varying float alongTube;
  void main() {
    vec3 normal = normalize(normalView);
    float facing = max(0.0, normal.z);
    float rim = pow(1.0 - facing, 1.6);
    vec3 top = normalize(vec3(-0.23, 0.74, 0.61));
    vec3 bounce = normalize(vec3(0.23, -0.7, 0.65));
    float reflection = pow(max(0.0, dot(top, normal)), 24.0);
    float bottom = pow(max(0.0, dot(bounce, normal)), 14.0);
    if (layer < -0.5) {
      gl_FragColor = vec4(tint, 0.23);
    } else if (layer > 0.5) {
      gl_FragColor = vec4(tint, 0.19 * pow(facing, 2.5));
    } else {
      vec3 color = mix(tint * (0.34 + rim * 0.45), gleam, reflection * 0.82 + bottom * 0.24);
      gl_FragColor = vec4(color, min(0.88, 0.16 + rim * 0.58 + reflection * 0.66 + bottom * 0.26));
    }
    if (fadeIn > 0.001) gl_FragColor.a *= smoothstep(0.004, fadeIn, alongTube);
    #include <colorspace_fragment>
  }
`;

const COLLAR_PROFILE = [
  new Vector2(0.151, -0.092),
  new Vector2(0.181, -0.092),
  new Vector2(0.194, -0.075),
  new Vector2(0.194, -0.054),
  new Vector2(0.181, -0.044),
  new Vector2(0.177, -0.008),
  new Vector2(0.177, 0.036),
  new Vector2(0.189, 0.044),
  new Vector2(0.189, 0.066),
  new Vector2(0.172, 0.086),
  new Vector2(0.151, 0.086),
  new Vector2(0.151, -0.092),
];
const INLET_FADE = 0.16;

export function FlowPipe({
  inlet,
  color,
  reducedMotion,
}: {
  inlet: boolean;
  color: string;
  reducedMotion: boolean;
}) {
  const { path, socket, collarRotation, fitting, fittingRotation } = useMemo(
    () => pipeLayout(inlet),
    [inlet],
  );
  const colors = useMemo(() => {
    const tint = new Color(color);
    const gleam = tint.clone().lerp(new Color("#eef9f6"), 0.64);
    const uniforms = (layer: number) => ({
      tint: { value: tint },
      gleam: { value: gleam },
      layer: { value: layer },
      fadeIn: { value: inlet ? INLET_FADE : 0 },
    });
    return {
      tint,
      gleam,
      metal: tint.clone().lerp(new Color("#62736d"), 0.89),
      core: uniforms(-1),
      shell: uniforms(0),
      halo: uniforms(1),
    };
  }, [color, inlet]);

  return (
    <group>
      <mesh renderOrder={1}>
        <tubeGeometry args={[path, 76, TUBE_RADIUS * 0.63, 9, false]} />
        <shaderMaterial
          uniforms={colors.core}
          vertexShader={tubeVertex}
          fragmentShader={tubeFragment}
          transparent
          depthWrite={false}
          toneMapped={false}
          blending={AdditiveBlending}
        />
      </mesh>
      <mesh renderOrder={4}>
        <tubeGeometry args={[path, 76, TUBE_RADIUS * 1.63, 14, false]} />
        <shaderMaterial
          uniforms={colors.halo}
          vertexShader={tubeVertex}
          fragmentShader={tubeFragment}
          transparent
          depthWrite={false}
          toneMapped={false}
          blending={AdditiveBlending}
        />
      </mesh>
      <mesh renderOrder={5}>
        <tubeGeometry args={[path, 76, TUBE_RADIUS, 18, false]} />
        <shaderMaterial
          uniforms={colors.shell}
          vertexShader={tubeVertex}
          fragmentShader={tubeFragment}
          transparent
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <Collar
        position={socket}
        quaternion={collarRotation}
        color={colors.metal}
      />
      <Collar
        position={fitting}
        quaternion={fittingRotation}
        color={colors.metal}
      />
      <FlowPackets
        path={path}
        tint={colors.tint}
        gleam={colors.gleam}
        fadeIn={inlet ? INLET_FADE : 0}
        reducedMotion={reducedMotion}
      />
    </group>
  );
}

function Collar({
  position,
  quaternion,
  color,
}: {
  position: Vector3;
  quaternion: Quaternion;
  color: Color;
}) {
  return (
    <mesh position={position} quaternion={quaternion}>
      <latheGeometry args={[COLLAR_PROFILE, 28]} />
      <meshPhysicalMaterial
        color={color}
        metalness={0.55}
        roughness={0.25}
        clearcoat={0.85}
      />
    </mesh>
  );
}

function FlowPackets({
  path,
  tint,
  gleam,
  fadeIn,
  reducedMotion,
}: {
  path: CurvePath<Vector3>;
  tint: Color;
  gleam: Color;
  fadeIn: number;
  reducedMotion: boolean;
}) {
  const dots = useRef<InstancedMesh>(null);
  const glow = useRef<InstancedMesh>(null);
  const progress = useRef(0);
  const sample = useMemo(
    () => ({
      points: path.getSpacedPoints(108),
      count: Math.max(4, Math.round(path.getLength() / 0.38)),
      speed: 0.9 / path.getLength(),
      matrix: new Matrix4(),
      center: new Vector3(),
    }),
    [path],
  );

  const place = useCallback(
    (phaseOffset: number) => {
      if (!dots.current || !glow.current) return;
      const { points, count, matrix, center } = sample;
      for (let i = 0; i < count; i++) {
        const phase = (phaseOffset + (i + 0.5) / count) % 1;
        const offset = phase * (points.length - 1);
        const index = Math.min(points.length - 2, Math.floor(offset));
        const size =
          (0.83 + (i % 3) * 0.13) *
          Math.min(1, phase / Math.max(fadeIn, 1 / 18), (1 - phase) * 18);
        center.lerpVectors(points[index], points[index + 1], offset - index);
        matrix.makeScale(size, size, size).setPosition(center);
        dots.current.setMatrixAt(i, matrix);
        glow.current.setMatrixAt(i, matrix);
      }
      dots.current.instanceMatrix.needsUpdate = true;
      glow.current.instanceMatrix.needsUpdate = true;
    },
    [fadeIn, sample],
  );

  useLayoutEffect(() => {
    place(reducedMotion ? 0 : progress.current);
  }, [place, reducedMotion]);
  useFrame((_, delta) => {
    if (reducedMotion) return;
    progress.current =
      (progress.current + Math.min(delta, 0.065) * sample.speed) % 1;
    place(progress.current);
  });

  return (
    <>
      <instancedMesh
        ref={glow}
        args={[undefined, undefined, sample.count]}
        frustumCulled={false}
        renderOrder={2}
      >
        <sphereGeometry args={[0.079, 10, 6]} />
        <meshBasicMaterial
          color={tint}
          transparent
          opacity={0.18}
          depthWrite={false}
          toneMapped={false}
          blending={AdditiveBlending}
        />
      </instancedMesh>
      <instancedMesh
        ref={dots}
        args={[undefined, undefined, sample.count]}
        frustumCulled={false}
        renderOrder={3}
      >
        <sphereGeometry args={[0.036, 10, 7]} />
        <meshBasicMaterial
          color={gleam}
          transparent
          opacity={0.93}
          depthWrite={false}
          toneMapped={false}
          blending={AdditiveBlending}
        />
      </instancedMesh>
    </>
  );
}
