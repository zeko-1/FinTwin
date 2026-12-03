"use client";

import { RoundedBox } from "@react-three/drei";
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
const EDGE = 0.041;
const CORNER = 0.047;
const INNER = 0.022;
const FACES = [-1, 1] as const;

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
    <group position-x={x} rotation-y={TANK_YAW}>
      <RoundedBox
        args={[TANK_WIDTH + 0.3, 0.35, TANK_DEPTH + 0.31]}
        radius={0.13}
        smoothness={4}
        position-y={0.22}
      >
        <meshPhysicalMaterial
          color={palette.pedestal}
          roughness={0.47}
          metalness={0.14}
          clearcoat={0.66}
          clearcoatRoughness={0.28}
        />
      </RoundedBox>
      <RoundedBox
        args={[TANK_WIDTH + 0.1, 0.12, TANK_DEPTH + 0.11]}
        radius={0.05}
        smoothness={3}
        position-y={TANK_BOTTOM - 0.055}
      >
        <meshPhysicalMaterial
          color={palette.cap}
          roughness={0.34}
          metalness={0.08}
          clearcoat={0.82}
          clearcoatRoughness={0.27}
        />
      </RoundedBox>

      <TankLiquid {...{ fill, color, highlight, reducedMotion }} />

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
                transparency={front ? 0.072 : 0.026}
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
                transparency={nearSide ? 0.096 : 0.028}
              />
            </mesh>

            {[TANK_BOTTOM, TANK_TOP].map((y) => (
              <group key={y}>
                <Rim
                  position={[0, y, face * HALF_D]}
                  size={[TANK_WIDTH + EDGE, EDGE, EDGE]}
                  color={palette.rim}
                />
                <Rim
                  position={[face * HALF_W, y, 0]}
                  size={[EDGE, EDGE, TANK_DEPTH]}
                  color={palette.rim}
                />
                <Glint
                  position={[0, y + EDGE / 2, face * (HALF_D - INNER)]}
                  size={[TANK_WIDTH - 0.12, 0.009, 0.012]}
                  color={palette.gleam}
                />
                <Glint
                  position={[face * (HALF_W - INNER), y + EDGE / 2, 0]}
                  size={[0.012, 0.009, TANK_DEPTH - 0.12]}
                  color={palette.gleam}
                />
              </group>
            ))}

            {FACES.map((side) => (
              <group key={side}>
                <Rim
                  position={[face * HALF_W, CENTRE_Y, side * HALF_D]}
                  size={[CORNER, HEIGHT, CORNER]}
                  color={palette.rim}
                />
                <Glint
                  position={[
                    face * (HALF_W - INNER),
                    CENTRE_Y,
                    side * (HALF_D + 0.035),
                  ]}
                  size={[0.01, HEIGHT - 0.1, 0.01]}
                  color={palette.gleam}
                />
              </group>
            ))}
          </group>
        );
      })}
    </group>
  );
}

type RailProps = {
  position: [number, number, number];
  size: [number, number, number];
  color: string;
};

function Rim({ position, size, color }: RailProps) {
  return (
    <RoundedBox args={size} position={position} radius={0.019} smoothness={2}>
      <meshPhysicalMaterial
        color={color}
        metalness={0.06}
        roughness={0.23}
        clearcoat={0.82}
        clearcoatRoughness={0.24}
        transparent
        opacity={0.57}
      />
    </RoundedBox>
  );
}

function Glint({ position, size, color }: RailProps) {
  return (
    <mesh position={position}>
      <boxGeometry args={size} />
      <meshPhysicalMaterial
        color={color}
        emissive={color}
        emissiveIntensity={0.035}
        roughness={0.23}
        clearcoat={0.92}
      />
    </mesh>
  );
}
