"use client";

import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useRef } from "react";
import type { Group, Mesh, PlaneGeometry } from "three";

export const WATER_BASE = 0.49;
export const WATER_H = 1.76;
const WIDTH = 2.06;
const DEPTH = 1.26;
const BUBBLES = 12;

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
  const volume = useRef<Mesh>(null);
  const surface = useRef<Mesh<PlaneGeometry>>(null);
  const feedback = useRef<Group>(null);
  const level = useRef(fill);
  const elapsed = useRef(0);
  const wave = useRef({ x: 0, z: 0, age: 2, changed: false });

  useFrame((_, delta) => {
    const body = volume.current;
    const top = surface.current;
    if (!body || !top) return;
    const step = Math.min(delta, 0.06);
    const ripple = wave.current;
    level.current =
      reducedMotion || Math.abs(fill - level.current) < 0.001
        ? fill
        : fill + (level.current - fill) * Math.exp(-8 * step);
    const height = WATER_H * level.current;
    const wet = height > 0.003;
    body.visible = top.visible = wet;
    body.scale.y = height;
    body.position.y = WATER_BASE + height / 2;
    top.position.y = WATER_BASE + height + 0.006;

    if (ripple.changed || ripple.age < 1.1) {
      ripple.age += step;
      const active = !reducedMotion && wet && ripple.age < 1.1;
      const positions = top.geometry.attributes.position;
      for (let i = 0; i < positions.count; i++) {
        const distance = Math.hypot(
          positions.getX(i) - ripple.x,
          -positions.getY(i) - ripple.z,
        );
        positions.setZ(
          i,
          active
            ? Math.min(0.043, height * 0.4) *
                Math.sin(distance * 10 - ripple.age * 19) *
                Math.exp(-ripple.age * 4.2 - distance * 1.3)
            : 0,
        );
      }
      positions.needsUpdate = true;
      top.geometry.computeVertexNormals();
      ripple.changed = active;
    }

    if (!feedback.current) return;
    feedback.current.visible = !reducedMotion && height > 0.09;
    if (!feedback.current.visible) return;
    elapsed.current += step;
    feedback.current.children.forEach((bubble, i) => {
      const phase =
        (elapsed.current * (0.18 + (i % 3) * 0.045) + i / BUBBLES) % 1;
      bubble.position.set(
        ((i * 0.37) % 1.55) -
          0.77 +
          0.045 * Math.sin(elapsed.current * 1.3 + i),
        WATER_BASE + phase * height,
        ((i * 0.23) % 0.94) - 0.47,
      );
      bubble.scale.setScalar(
        (0.6 + (i % 4) * 0.18) * Math.min(1, 10 * phase, 10 * (1 - phase)),
      );
    });
  });

  function move(event: ThreeEvent<PointerEvent>) {
    if (reducedMotion || level.current < 0.002) return;
    const point = event.object.worldToLocal(event.point.clone());
    wave.current = {
      x: Math.max(-1, Math.min(1, point.x)),
      z: Math.max(-0.6, Math.min(0.6, (point.y - 0.9) * 0.65)),
      age: 0,
      changed: true,
    };
  }

  return (
    <group>
      <mesh ref={volume} visible={false} renderOrder={2}>
        <boxGeometry args={[WIDTH, 1, DEPTH]} />
        <meshPhysicalMaterial
          color={color}
          roughness={0.29}
          metalness={0.08}
          clearcoat={0.72}
          clearcoatRoughness={0.25}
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
        <planeGeometry args={[WIDTH, DEPTH, 32, 20]} />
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
      {!reducedMotion && (
        <group ref={feedback} visible={false}>
          {Array.from({ length: BUBBLES }, (_, i) => (
            <mesh key={i} renderOrder={4}>
              <sphereGeometry args={[0.037, 8, 6]} />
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
      <mesh position={[0, 1.4, 0.8]} onPointerMove={move}>
        <planeGeometry args={[2.24, 1.94]} />
        <meshBasicMaterial visible={false} />
      </mesh>
    </group>
  );
}
