import { RoundedBox } from "@react-three/drei";
import { useEffect, useMemo } from "react";
import { DataTexture, LinearFilter, RGBAFormat } from "three";
import type { TankPalette } from "./tank-palette";
import { TANK_CENTER } from "./tank-scene-layout";

function softContactMap() {
  const size = 64;
  const pixels = new Uint8Array(size * size * 4);
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const x = (2 * col) / (size - 1) - 1;
      const z = (2 * row) / (size - 1) - 1;
      const falloff = Math.max(0, 1 - Math.hypot(x, z));
      const i = (row * size + col) * 4;
      pixels[i] = pixels[i + 1] = pixels[i + 2] = 255;
      pixels[i + 3] = Math.round(255 * falloff ** 1.65);
    }
  }
  const map = new DataTexture(pixels, size, size, RGBAFormat);
  map.minFilter = map.magFilter = LinearFilter;
  map.needsUpdate = true;
  return map;
}

export function TankGround({
  palette,
  testedX,
  dark,
}: {
  palette: TankPalette;
  testedX: number;
  dark: boolean;
}) {
  const map = useMemo(softContactMap, []);
  useEffect(() => () => map.dispose(), [map]);

  return (
    <>
      <RoundedBox
        args={[10.62, 0.15, 3.65]}
        radius={0.07}
        smoothness={4}
        position={[0, -0.035, 0.03]}
        renderOrder={-3}
      >
        <meshPhysicalMaterial
          color={palette.floor}
          roughness={0.34}
          clearcoat={0.86}
          clearcoatRoughness={0.24}
          transparent
          opacity={dark ? 0.82 : 0.69}
          depthWrite={false}
        />
      </RoundedBox>
      {[-TANK_CENTER, TANK_CENTER].map((x) => (
        <group key={x}>
          <mesh
            rotation-x={-Math.PI / 2}
            position={[x, 0.046, 0.04]}
            renderOrder={-2}
          >
            <planeGeometry args={[4.4, 3.38]} />
            <meshBasicMaterial
              map={map}
              color={dark ? "#081729" : "#28537e"}
              opacity={dark ? 1 : 0.72}
              transparent
              depthWrite={false}
            />
          </mesh>
          <mesh
            rotation-x={-Math.PI / 2}
            position={[x, 0.05, 0.91]}
            renderOrder={-1}
          >
            <planeGeometry args={[3.42, 1.57]} />
            <meshBasicMaterial
              map={map}
              color={
                x === testedX
                  ? palette.tested.highlight
                  : palette.alternative.highlight
              }
              opacity={dark ? 0.62 : 0.41}
              transparent
              depthWrite={false}
            />
          </mesh>
        </group>
      ))}
    </>
  );
}
