"use client";

import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  CylinderGeometry,
  Matrix4,
  Plane,
  Ray,
  Vector3,
  type Group,
  type LineLoop,
  type Mesh,
  type PlaneGeometry,
} from "three";
import {
  TANK_BOTTOM,
  TANK_DEPTH,
  TANK_TOP,
  TANK_WIDTH,
  WATER_BASE,
  WATER_H,
} from "./tank-scene-layout";

const WIDTH = TANK_WIDTH - 0.11;
const DEPTH = TANK_DEPTH - 0.11;
const HALF_WIDTH = WIDTH / 2;
const HALF_DEPTH = DEPTH / 2;
const BUBBLES = 12;
const RIPPLE_SECONDS = 1.1;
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
  const feedback = useRef<Group>(null);
  const level = useRef(target);
  const elapsed = useRef(0);
  const wave = useRef({ x: 0, z: 0, age: RIPPLE_SECONDS });
  const surfaceState = useRef({ height: -1, moving: false });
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
    const ripple = wave.current;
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
      ripple.age += step;
    } else {
      ripple.age = RIPPLE_SECONDS;
    }

    if (
      wet &&
      (moving ||
        surfaceState.current.moving ||
        surfaceState.current.height !== height)
    ) {
      const active = moving && ripple.age < RIPPLE_SECONDS;
      const positions = top.geometry.attributes.position;
      const time = elapsed.current;
      const idleAmplitude = Math.min(0.017, height * 0.13);
      const pointerAmplitude = Math.min(0.052, height * 0.21);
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
        let pulse = 0;
        if (active) {
          const distance = Math.hypot(x - ripple.x, z - ripple.z);
          pulse =
            pointerAmplitude *
            Math.sin(distance * 11 - ripple.age * 20) *
            Math.exp(-ripple.age * 4.4 - distance * 1.4) *
            Math.min(1, ripple.age / 0.055);
        }
        positions.setZ(i, Math.min(headroom, lip + middle * (idle + pulse)));
      }
      positions.needsUpdate = true;
      top.geometry.computeVertexNormals();
    }
    surfaceState.current.height = height;
    surfaceState.current.moving = moving;

    if (!feedback.current) return;
    feedback.current.visible = moving && height > 0.09;
    if (!feedback.current.visible) return;
    feedback.current.children.forEach((bubble, i) => {
      const phase =
        (elapsed.current * (0.18 + (i % 3) * 0.045) + i / BUBBLES) % 1;
      bubble.position.set(
        (((i * 0.37) % 1) - 0.5) * WIDTH * 0.55 +
          0.045 * Math.sin(elapsed.current * 1.3 + i),
        WATER_BASE + (0.04 + phase * 0.9) * height,
        (((i * 0.23) % 1) - 0.5) * DEPTH * 0.66,
      );
      bubble.scale.setScalar(
        (0.6 + (i % 4) * 0.18) * Math.min(1, 10 * phase, 10 * (1 - phase)),
      );
    });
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
    const x = Math.max(
      -HALF_WIDTH + 0.03,
      Math.min(HALF_WIDTH - 0.03, point.x),
    );
    const z = Math.max(
      -HALF_DEPTH + 0.03,
      Math.min(HALF_DEPTH - 0.03, point.z),
    );
    const ripple = wave.current;
    if (ripple.age < 0.12 && Math.hypot(x - ripple.x, z - ripple.z) < 0.06)
      return;
    wave.current = { x, z, age: 0 };
  }

  return (
    <group ref={liquid}>
      <mesh ref={volume} geometry={walls} visible={false} renderOrder={2}>
        <meshPhysicalMaterial
          color={color}
          roughness={0.29}
          metalness={0.08}
          clearcoat={0.72}
          clearcoatRoughness={0.25}
          flatShading
          transparent
          opacity={0.66}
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
        <meshPhysicalMaterial
          color={highlight}
          roughness={0.26}
          metalness={0.09}
          clearcoat={0.92}
          clearcoatRoughness={0.13}
          transparent
          opacity={0.78}
          depthWrite={false}
        />
      </mesh>
      <lineLoop ref={meniscus} visible={false} renderOrder={4}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[MENISCUS, 3]} />
        </bufferGeometry>
        <lineBasicMaterial
          color={highlight}
          transparent
          opacity={0.66}
          depthWrite={false}
        />
      </lineLoop>
      {!reducedMotion && (
        <group ref={feedback} visible={false}>
          {Array.from({ length: BUBBLES }, (_, i) => (
            <mesh key={i} renderOrder={4}>
              <sphereGeometry args={[0.024, 8, 6]} />
              <meshBasicMaterial
                color={highlight}
                transparent
                opacity={i % 3 ? 0.55 : 0.82}
                depthWrite={false}
              />
            </mesh>
          ))}
        </group>
      )}
      {!reducedMotion && (
        <mesh position-y={(TANK_TOP + TANK_BOTTOM) / 2} onPointerMove={move}>
          <boxGeometry
            args={[TANK_WIDTH, TANK_TOP - TANK_BOTTOM, TANK_DEPTH]}
          />
          <meshBasicMaterial visible={false} />
        </mesh>
      )}
    </group>
  );
}
