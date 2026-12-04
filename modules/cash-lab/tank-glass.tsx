"use client";

import { RoundedBox } from "@react-three/drei";
import { useEffect, useMemo } from "react";
import { ExtrudeGeometry, Path, Shape } from "three";
import { TankLiquid } from "./tank-liquid";
import type { TankPalette } from "./tank-palette";
import { TankPane } from "./tank-pane";
import {
  TANK_BOTTOM,
  TANK_DEPTH,
  TANK_TOP,
  TANK_WIDTH,
  TANK_YAW,
} from "./tank-scene-layout";

const HEIGHT = TANK_TOP - TANK_BOTTOM;
const CENTRE_Y = (TANK_TOP + TANK_BOTTOM) / 2;
const HALF_W = TANK_WIDTH / 2;
const HALF_D = TANK_DEPTH / 2;
const CORNER = 0.062;
const GLASS_WALL = 0.055;
const FACES = [-1, 1] as const;

function roundedPerimeter(path: Path, x: number, y: number, r: number) {
  path.moveTo(-x + r, -y);
  path.lineTo(x - r, -y);
  path.quadraticCurveTo(x, -y, x, -y + r);
  path.lineTo(x, y - r);
  path.quadraticCurveTo(x, y, x - r, y);
  path.lineTo(-x + r, y);
  path.quadraticCurveTo(-x, y, -x, y - r);
  path.lineTo(-x, -y + r);
  path.quadraticCurveTo(-x, -y, -x + r, -y);
  path.closePath();
}

function tankLipGeometry() {
  const outer = new Shape();
  const inner = new Path();
  roundedPerimeter(outer, HALF_W, HALF_D, 0.08);
  roundedPerimeter(inner, HALF_W - GLASS_WALL, HALF_D - GLASS_WALL, 0.048);
  outer.holes.push(inner);
  return new ExtrudeGeometry(outer, {
    depth: 0.022,
    bevelThickness: 0.014,
    bevelSize: 0.009,
    bevelSegments: 2,
    steps: 1,
    curveSegments: 6,
  }).rotateX(-Math.PI / 2);
}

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
  const lip = useMemo(tankLipGeometry, []);
  useEffect(() => () => lip.dispose(), [lip]);

  return (
    <group position-x={x} rotation-y={TANK_YAW}>
      <RoundedBox
        args={[TANK_WIDTH + 0.41, 0.38, TANK_DEPTH + 0.37]}
        radius={0.088}
        smoothness={4}
        position-y={0.217}
      >
        <meshPhysicalMaterial
          color={palette.pedestal}
          roughness={0.33}
          metalness={0.46}
          clearcoat={0.75}
          clearcoatRoughness={0.26}
        />
      </RoundedBox>
      <RoundedBox
        args={[TANK_WIDTH + 0.4, 0.048, TANK_DEPTH + 0.36]}
        radius={0.025}
        smoothness={3}
        position-y={0.404}
      >
        <meshPhysicalMaterial
          color={palette.cap}
          roughness={0.28}
          metalness={0.62}
          clearcoat={0.78}
        />
      </RoundedBox>
      <RoundedBox
        args={[TANK_WIDTH + 0.03, 0.096, TANK_DEPTH + 0.03]}
        radius={0.036}
        smoothness={3}
        position-y={TANK_BOTTOM - 0.02}
        renderOrder={1}
      >
        <meshPhysicalMaterial
          color={palette.rim}
          roughness={0.13}
          clearcoat={0.94}
          transparent
          opacity={0.5}
          depthWrite={false}
        />
      </RoundedBox>

      <TankLiquid {...{ fill, color, highlight, reducedMotion }} />

      {/* Beveled glass cross-section around an actual opening, not a lid. */}
      <mesh geometry={lip} position-y={TANK_TOP} renderOrder={7}>
        <meshPhysicalMaterial
          color={palette.rim}
          emissive={palette.gleam}
          emissiveIntensity={0.19}
          metalness={0.16}
          roughness={0.12}
          clearcoat={1}
          clearcoatRoughness={0.11}
          transparent
          opacity={0.81}
          depthWrite={false}
        />
      </mesh>

      {FACES.map((face) => {
        // With negative yaw the camera sees the local +X side and +Z front.
        // Draw far panes beneath the liquid and near panes over it.
        const front = face === 1;
        const nearSide = face === (TANK_YAW < 0 ? 1 : -1);
        return (
          <group key={face}>
            <mesh
              position={[0, CENTRE_Y, face * (HALF_D - 0.009)]}
              renderOrder={front ? 6 : 0}
            >
              <planeGeometry args={[TANK_WIDTH, HEIGHT]} />
              <TankPane
                tint={palette.glass}
                gleam={palette.gleam}
                transparency={front ? 0.021 : 0.015}
              />
            </mesh>
            <mesh
              position={[face * (HALF_W - 0.009), CENTRE_Y, 0]}
              rotation-y={Math.PI / 2}
              renderOrder={nearSide ? 5 : 1}
            >
              <planeGeometry args={[TANK_DEPTH, HEIGHT]} />
              <TankPane
                tint={nearSide ? palette.rim : palette.glass}
                gleam={palette.gleam}
                transparency={nearSide ? 0.034 : 0.015}
              />
            </mesh>

            {FACES.map((side) => (
              <GlassBevel
                key={side}
                position={[
                  face * (HALF_W - 0.012),
                  CENTRE_Y,
                  side * (HALF_D - 0.012),
                ]}
                color={palette.rim}
                gleam={palette.gleam}
                front={side === 1 || nearSide}
              />
            ))}
          </group>
        );
      })}
    </group>
  );
}

function GlassBevel({
  position,
  color,
  gleam,
  front,
}: {
  position: [number, number, number];
  color: string;
  gleam: string;
  front: boolean;
}) {
  return (
    <RoundedBox
      args={[CORNER, HEIGHT - 0.005, CORNER]}
      position={position}
      radius={0.022}
      smoothness={3}
      renderOrder={front ? 7 : 1}
    >
      <meshPhysicalMaterial
        color={color}
        emissive={gleam}
        emissiveIntensity={front ? 0.18 : 0.045}
        metalness={0.22}
        roughness={0.14}
        clearcoat={0.98}
        clearcoatRoughness={0.13}
        transparent
        opacity={front ? 0.66 : 0.36}
        depthWrite={false}
      />
    </RoundedBox>
  );
}
