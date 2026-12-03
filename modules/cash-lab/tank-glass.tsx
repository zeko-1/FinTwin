"use client";

import { RoundedBox } from "@react-three/drei";
import { useMemo } from "react";
import { CatmullRomCurve3, DoubleSide, Vector3 } from "three";
import { TankLiquid } from "./tank-liquid";

const WIDTH = 2.18;
const DEPTH = 1.38;
const BOTTOM = 0.43;
const TOP = 2.43;
const GLASS = "#deefff";

export function TankGlass({
  x,
  fill,
  color,
  highlight,
  reducedMotion,
}: {
  x: number;
  fill: number;
  color: string;
  highlight: string;
  reducedMotion: boolean;
}) {
  return (
    <group position-x={x}>
      <RoundedBox
        args={[2.46, 0.35, 1.78]}
        radius={0.1}
        smoothness={3}
        position-y={0.225}
      >
        <meshStandardMaterial color="#19354c" roughness={0.72} />
      </RoundedBox>
      <RoundedBox
        args={[2.3, 0.13, 1.53]}
        radius={0.06}
        smoothness={3}
        position-y={0.44}
      >
        <meshStandardMaterial
          color="#6284a2"
          roughness={0.48}
          metalness={0.23}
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
            <meshBasicMaterial
              color={GLASS}
              transparent
              opacity={face === 1 ? 0.105 : 0.065}
              depthWrite={false}
              side={DoubleSide}
            />
          </mesh>
          <mesh
            position={[(face * WIDTH) / 2, (TOP + BOTTOM) / 2, 0]}
            rotation-y={Math.PI / 2}
            renderOrder={5}
          >
            <planeGeometry args={[DEPTH, TOP - BOTTOM]} />
            <meshBasicMaterial
              color="#abd2ee"
              transparent
              opacity={0.155}
              depthWrite={false}
              side={DoubleSide}
            />
          </mesh>
          {[BOTTOM, TOP].map((y) => (
            <group key={y}>
              <Rim
                position={[0, y, (face * DEPTH) / 2]}
                size={[WIDTH + 0.02, 0.025, 0.025]}
              />
              <Rim
                position={[(face * WIDTH) / 2, y, 0]}
                size={[0.025, 0.025, DEPTH]}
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
}: {
  position: [number, number, number];
  size: [number, number, number];
}) {
  return (
    <mesh position={position}>
      <boxGeometry args={size} />
      <meshStandardMaterial color="#c0dff5" metalness={0.18} roughness={0.37} />
    </mesh>
  );
}

export function FlowPipe({ inlet }: { inlet: boolean }) {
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
  const color = inlet ? "#59b7cd" : "#ed916e";

  return (
    <group>
      <mesh>
        <tubeGeometry args={[path, 44, 0.105, 9, false]} />
        <meshStandardMaterial color={color} metalness={0.31} roughness={0.37} />
      </mesh>
      <mesh
        position={[inlet ? 4.5 : -4.5, inlet ? 0.36 : 0.34, 0.07]}
        rotation-z={Math.PI / 2}
      >
        <cylinderGeometry args={[0.15, 0.15, 0.15, 16]} />
        <meshStandardMaterial color={color} metalness={0.43} roughness={0.32} />
      </mesh>
    </group>
  );
}
