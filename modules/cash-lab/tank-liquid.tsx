"use client";

import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Color,
  CylinderGeometry,
  Matrix4,
  Plane,
  Ray,
  Vector3,
  type Group,
  type InstancedMesh,
  type LineLoop,
  type Mesh,
  type PlaneGeometry,
} from "three";
import {
  createPointerRipple,
  pointerWaveHeight,
  removeSettledRipples,
  type TankRipple,
} from "./tank-ripple";
import {
  TANK_BOTTOM,
  TANK_DEPTH,
  TANK_TOP,
  TANK_WIDTH,
  WATER_BASE,
  WATER_H,
} from "./tank-scene-layout";
import { waterSurface, waterVertex, waterWalls } from "./tank-water-light";

const WIDTH = TANK_WIDTH - 0.11;
const DEPTH = TANK_DEPTH - 0.11;
const HALF_WIDTH = WIDTH / 2;
const HALF_DEPTH = DEPTH / 2;
const BUBBLES = 22;
const MENISCUS = new Float32Array([
  -HALF_WIDTH,
  0,
  HALF_DEPTH,
  HALF_WIDTH,
  0,
  HALF_DEPTH,
  HALF_WIDTH,
  0,
  -HALF_DEPTH,
  -HALF_WIDTH,
  0,
  -HALF_DEPTH,
]);

export function TankLiquid({
  fill,
  color,
  highlight,
  reducedMotion,
}: {
  fill: number;
  color: string;
  highlight: string;
  reducedMotion: boolean;
}) {
  const target = Math.max(0, Math.min(1, fill));
  const liquid = useRef<Group>(null);
  const volume = useRef<Mesh>(null);
  const surface = useRef<Mesh<PlaneGeometry>>(null);
  const meniscus = useRef<LineLoop>(null);
  const feedback = useRef<InstancedMesh>(null);
  const level = useRef(target);
  const elapsed = useRef(0);
  const ripples = useRef<TankRipple[]>([]);
  const surfaceState = useRef({ height: -1, moving: false });
  const [uniforms] = useState(() => ({
    tint: { value: new Color(color) },
    edgeTint: { value: new Color(highlight) },
    time: { value: 0 },
  }));
  const bubbleMatrix = useMemo(() => new Matrix4(), []);
  const rimColor = useMemo(
    () => new Color(highlight).lerp(new Color("#fff4e8"), 0.28),
    [highlight],
  );
  useLayoutEffect(() => {
    uniforms.tint.value.set(color);
    uniforms.edgeTint.value.set(highlight);
  }, [color, highlight, uniforms]);
  const cursor = useMemo(
    () => ({
      inverse: new Matrix4(),
      ray: new Ray(),
      plane: new Plane(new Vector3(0, 1, 0)),
      intersection: new Vector3(),
    }),
    [],
  );
  // A square open-sided prism leaves the animated top as the only water cap.
  const walls = useMemo(
    () =>
      new CylinderGeometry(Math.SQRT1_2, Math.SQRT1_2, 1, 4, 1, true)
        .rotateY(Math.PI / 4)
        .scale(WIDTH, 1, DEPTH),
    [],
  );
  useEffect(() => () => walls.dispose(), [walls]);

  useFrame((_, delta) => {
    const body = volume.current;
    const top = surface.current;
    const edge = meniscus.current;
    if (!body || !top || !edge) return;
    const step = Math.min(delta, 0.06);
    level.current =
      reducedMotion || Math.abs(target - level.current) < 0.001
        ? target
        : target + (level.current - target) * Math.exp(-10 * step);
    const height = WATER_H * level.current;
    const wet = height > 0.003;
    const lift = Math.min(0.012, height * 0.075);
    const moving = wet && !reducedMotion;
    body.visible = top.visible = edge.visible = wet;
    body.scale.y = height + lift;
    body.position.y = WATER_BASE + body.scale.y / 2;
    top.position.y = WATER_BASE + height;
    edge.position.y = WATER_BASE + height + lift + 0.002;
    if (moving) {
      elapsed.current += step;
      removeSettledRipples(ripples.current, elapsed.current);
    } else {
      ripples.current.length = 0;
    }
    uniforms.time.value = reducedMotion ? 0 : elapsed.current;

    if (
      wet &&
      (moving ||
        surfaceState.current.moving ||
        surfaceState.current.height !== height)
    ) {
      const active = moving && ripples.current.length > 0;
      const positions = top.geometry.attributes.position;
      const time = elapsed.current;
      const idleAmplitude = Math.min(0.023, height * 0.13);
      const headroom = Math.max(0, TANK_TOP - top.position.y - 0.045);
      for (let i = 0; i < positions.count; i++) {
        const x = positions.getX(i);
        const z = -positions.getY(i);
        const side = Math.min(
          1,
          Math.max(Math.abs(x / HALF_WIDTH), Math.abs(z / HALF_DEPTH)),
        );
        const middle = Math.min(1, (1 - side) * 7);
        const lip = lift * side ** 12;
        const idle = moving
          ? idleAmplitude *
            (0.62 * Math.sin(x * 5.1 + z * 2.8 - time * 2.25) +
              0.38 * Math.sin(z * 7.7 - x * 1.8 + time * 1.65))
          : 0;
        const pulse = active
          ? pointerWaveHeight(ripples.current, x, z, time, height)
          : 0;
        positions.setZ(i, Math.min(headroom, lip + middle * (idle + pulse)));
      }
      positions.needsUpdate = true;
      top.geometry.computeVertexNormals();
    }
    surfaceState.current.height = height;
    surfaceState.current.moving = moving;

    const bubbles = feedback.current;
    if (!bubbles) return;
    bubbles.visible = moving && height > 0.09;
    if (!bubbles.visible) return;
    for (let i = 0; i < BUBBLES; i++) {
      const phase =
        (elapsed.current * (0.18 + (i % 3) * 0.045) + i / BUBBLES) % 1;
      const radius =
        (0.37 + (i % 5) * 0.18) * Math.min(1, 10 * phase, 10 * (1 - phase));
      bubbleMatrix
        .makeScale(radius, radius, radius)
        .setPosition(
          (((i * 0.37) % 1) - 0.5) * WIDTH * 0.53 +
            0.048 * Math.sin(elapsed.current * 1.45 + i),
          WATER_BASE + (0.05 + phase * 0.87) * height,
          (((i * 0.23) % 1) - 0.5) * DEPTH * 0.68,
        );
      bubbles.setMatrixAt(i, bubbleMatrix);
    }
    bubbles.instanceMatrix.needsUpdate = true;
  });

  function move(event: ThreeEvent<PointerEvent>) {
    const group = liquid.current;
    if (!group || reducedMotion || level.current < 0.002) return;
    cursor.inverse.copy(group.matrixWorld).invert();
    cursor.ray.copy(event.ray).applyMatrix4(cursor.inverse);
    cursor.plane.constant = -(WATER_BASE + WATER_H * level.current);
    // Project through the rotated tank into its own horizontal water plane.
    // A ray parallel to or pointing away from that plane uses the picked pane.
    const point =
      cursor.ray.intersectPlane(cursor.plane, cursor.intersection) ??
      cursor.intersection.copy(event.point).applyMatrix4(cursor.inverse);
    // Keep the impact just inside the pinned glass edges even if the pointer
    // approaches from above or over the front face instead of the water cap.
    const x = Math.max(
      -HALF_WIDTH * 0.84,
      Math.min(HALF_WIDTH * 0.84, point.x),
    );
    const z = Math.max(-HALF_DEPTH * 0.8, Math.min(HALF_DEPTH * 0.8, point.z));
    createPointerRipple(ripples.current, { x, z, startedAt: elapsed.current });
  }

  return (
    <group ref={liquid}>
      <mesh ref={volume} geometry={walls} visible={false} renderOrder={2}>
        <shaderMaterial
          uniforms={uniforms}
          vertexShader={waterVertex}
          fragmentShader={waterWalls}
          toneMapped={false}
          transparent
          depthWrite={false}
        />
      </mesh>
      <mesh
        ref={surface}
        visible={false}
        rotation={[-Math.PI / 2, 0, 0]}
        renderOrder={3}
      >
        <planeGeometry args={[WIDTH, DEPTH, 30, 20]} />
        <shaderMaterial
          uniforms={uniforms}
          vertexShader={waterVertex}
          fragmentShader={waterSurface}
          toneMapped={false}
          transparent
          depthWrite={false}
        />
      </mesh>
      <lineLoop ref={meniscus} visible={false} renderOrder={4}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[MENISCUS, 3]} />
        </bufferGeometry>
        <lineBasicMaterial
          color={rimColor}
          transparent
          toneMapped={false}
          opacity={0.87}
          depthWrite={false}
        />
      </lineLoop>
      {!reducedMotion && (
        <instancedMesh
          ref={feedback}
          args={[undefined, undefined, BUBBLES]}
          visible={false}
          frustumCulled={false}
          renderOrder={4}
        >
          <sphereGeometry args={[0.025, 9, 7]} />
          <meshPhysicalMaterial
            color={highlight}
            roughness={0.16}
            metalness={0.2}
            clearcoat={1}
            emissive={highlight}
            emissiveIntensity={0.29}
            transparent
            opacity={0.67}
            depthWrite={false}
          />
        </instancedMesh>
      )}
      {!reducedMotion && (
        <mesh
          position-y={(TANK_TOP + TANK_BOTTOM) / 2}
          onPointerOver={move}
          onPointerMove={move}
        >
          <boxGeometry
            args={[TANK_WIDTH, TANK_TOP - TANK_BOTTOM, TANK_DEPTH]}
          />
          <meshBasicMaterial visible={false} />
        </mesh>
      )}
    </group>
  );
}
