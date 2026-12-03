"use client";

import { RoundedBox } from "@react-three/drei";
import { useMemo } from "react";
import { CatmullRomCurve3, Vector3 } from "three";
import { TankLiquid } from "./tank-liquid";
import type { TankPalette } from "./tank-palette";
import { TankPane } from "./tank-pane";

const WIDTH = 2.18;
const DEPTH = 1.38;
const BOTTOM = 0.43;
const TOP = 2.43;

export function TankGlass({
  x,
  fill,
  color,
  highlight,
  palette,
  reducedMotion,
}: {
  x: number;
  fill: number;
  color: string;
  highlight: string;
  palette: TankPalette;
  reducedMotion: boolean;
}) {
  return (
    <group position-x={x}>
      <RoundedBox
        args={[2.46, 0.35, 1.78]}
        radius={0.15}
        smoothness={4}
        position-y={0.225}
      >
        <meshPhysicalMaterial
          color={palette.pedestal}
          roughness={0.42}
          metalness={0.13}
          clearcoat={0.72}
          clearcoatRoughness={0.22}
        />
      </RoundedBox>
      <RoundedBox
        args={[2.3, 0.13, 1.53]}
        radius={0.06}
        smoothness={3}
        position-y={0.44}
      >
        <meshPhysicalMaterial
          color={palette.cap}
          roughness={0.31}
          metalness={0.12}
          clearcoat={0.85}
          clearcoatRoughness={0.19}
        />
      </RoundedBox>
      <TankLiquid {...{ fill, color, highlight, reducedMotion }} />
      {[-1, 1].map((face) => (
        <group key={face}>
          <mesh
            position={[0, (TOP + BOTTOM) / 2, (face * DEPTH) / 2]}
            renderOrder={face === 1 ? 6 : 1}
          >
            <planeGeometry args={[WIDTH, TOP - BOTTOM]} />
            <TankPane
              tint={palette.glass}
              gleam={palette.gleam}
              transparency={face === 1 ? 0.09 : 0.05}
            />
          </mesh>
          <mesh
            position={[(face * WIDTH) / 2, (TOP + BOTTOM) / 2, 0]}
            rotation-y={Math.PI / 2}
            renderOrder={5}
          >
            <planeGeometry args={[DEPTH, TOP - BOTTOM]} />
            <TankPane
              tint={palette.rim}
              gleam={palette.gleam}
              transparency={0.11}
            />
          </mesh>
          {[BOTTOM, TOP].map((y) => (
            <group key={y}>
              <Rim
                position={[0, y, (face * DEPTH) / 2]}
                size={[WIDTH + 0.02, 0.025, 0.025]}
                color={palette.rim}
              />
              <Rim
                position={[(face * WIDTH) / 2, y, 0]}
                size={[0.025, 0.025, DEPTH]}
                color={palette.rim}
              />
              {y === TOP &&
                [-1, 1].map((z) => (
                  <Rim
                    key={z}
                    position={[
                      (face * WIDTH) / 2,
                      (BOTTOM + TOP) / 2,
                      (z * DEPTH) / 2,
                    ]}
                    size={[0.026, TOP - BOTTOM, 0.026]}
                    color={palette.rim}
                  />
                ))}
            </group>
          ))}
        </group>
      ))}
    </group>
  );
}

function Rim({
  position,
  size,
  color,
}: {
  position: [number, number, number];
  size: [number, number, number];
  color: string;
}) {
  return (
    <mesh position={position}>
      <boxGeometry args={size} />
      <meshPhysicalMaterial
        color={color}
        metalness={0.11}
        roughness={0.3}
        clearcoat={0.92}
        clearcoatRoughness={0.14}
      />
    </mesh>
  );
}

export function FlowPipe({ inlet, color }: { inlet: boolean; color: string }) {
  const path = useMemo(() => {
    const points = inlet
      ? [
          [4.68, 0.36, 0.07],
          [4.17, 0.36, 0.07],
          [3.88, 0.54, 0.07],
          [3.88, 2.51, 0.07],
          [3.71, 2.74, 0.07],
          [2.49, 2.74, 0.07],
          [2.29, 2.58, 0.07],
          [2.29, 2.4, 0.07],
        ]
      : [
          [-2.62, 0.72, 0.07],
          [-3.52, 0.72, 0.07],
          [-3.76, 0.54, 0.07],
          [-4.03, 0.34, 0.07],
          [-4.68, 0.34, 0.07],
        ];
    return new CatmullRomCurve3(
      points.map(([x, y, z]) => new Vector3(x, y, z)),
      false,
      "catmullrom",
      0.17,
    );
  }, [inlet]);
  return (
    <group>
      <mesh>
        <tubeGeometry args={[path, 44, 0.105, 9, false]} />
        <meshPhysicalMaterial
          color={color}
          metalness={0.18}
          roughness={0.32}
          clearcoat={0.92}
          clearcoatRoughness={0.17}
        />
      </mesh>
      <mesh
        position={[inlet ? 4.5 : -4.5, inlet ? 0.36 : 0.34, 0.07]}
        rotation-z={Math.PI / 2}
      >
        <cylinderGeometry args={[0.15, 0.15, 0.15, 16]} />
        <meshPhysicalMaterial
          color={color}
          metalness={0.28}
          roughness={0.29}
          clearcoat={0.83}
        />
      </mesh>
    </group>
  );
}
