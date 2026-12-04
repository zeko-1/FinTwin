import { useEffect, useMemo } from "react";
import {
  AdditiveBlending,
  Color,
  DataTexture,
  LinearFilter,
  RGBAFormat,
} from "three";
import type { TankPalette } from "./tank-palette";
import { TANK_CENTER } from "./tank-scene-layout";

function softContactMap() {
  const size = 64;
  const pixels = new Uint8Array(size * size * 4);
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const x = (2 * col) / (size - 1) - 1;
      const z = (2 * row) / (size - 1) - 1;
      const soft = Math.max(0, 1 - x ** 2 - z ** 2);
      const i = (row * size + col) * 4;
      pixels[i] = pixels[i + 1] = pixels[i + 2] = 255;
      pixels[i + 3] = Math.round(255 * soft ** 2.2);
    }
  }
  const map = new DataTexture(pixels, size, size, RGBAFormat);
  map.minFilter = map.magFilter = LinearFilter;
  map.needsUpdate = true;
  return map;
}

const floorVertex = /* glsl */ `
  varying vec2 floorUv;
  void main() {
    floorUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const floorFragment = /* glsl */ `
  uniform vec3 floorTint;
  uniform float lightLift;
  varying vec2 floorUv;
  void main() {
    vec2 centered = floorUv - vec2(0.5, 0.48);
    float edge = 1.0 - smoothstep(0.34, 0.5, abs(centered.x));
    float horizon = 1.0 - smoothstep(0.58, 0.93, floorUv.y);
    float foreground = smoothstep(0.035, 0.23, floorUv.y);
    float pooledLight = exp(-dot(centered * vec2(2.9, 3.6), centered * vec2(2.9, 3.6)));
    float grain = sin(floorUv.y * 284.0 + sin(floorUv.x * 37.0) * 1.55) * 0.019;
    vec3 color = floorTint * (0.57 + (0.5 + lightLift) * pooledLight + grain);
    gl_FragColor = vec4(color, 0.98 * horizon * foreground * edge);
    #include <colorspace_fragment>
  }
`;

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
  const uniforms = useMemo(
    () => ({
      floorTint: { value: new Color(palette.floor) },
      lightLift: { value: dark ? 0.06 : 0.19 },
    }),
    [palette.floor, dark],
  );
  useEffect(() => () => map.dispose(), [map]);

  return (
    <>
      <mesh
        rotation-x={-Math.PI / 2}
        position={[0, 0.025, 1.17]}
        renderOrder={-10}
      >
        <planeGeometry args={[12.1, 7.8]} />
        <shaderMaterial
          uniforms={uniforms}
          vertexShader={floorVertex}
          fragmentShader={floorFragment}
          transparent
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      {[-TANK_CENTER, TANK_CENTER].map((x) => {
        const tint =
          x === testedX ? palette.tested.color : palette.alternative.color;
        const gleam =
          x === testedX
            ? palette.tested.highlight
            : palette.alternative.highlight;
        return (
          <group key={x}>
            <mesh
              rotation-x={-Math.PI / 2}
              position={[x, 0.028, 0.06]}
              renderOrder={-9}
            >
              <planeGeometry args={[4.82, 3.45]} />
              <meshBasicMaterial
                map={map}
                color="#0b211b"
                opacity={dark ? 0.94 : 0.34}
                transparent
                depthWrite={false}
                toneMapped={false}
              />
            </mesh>
            <mesh
              rotation-x={-Math.PI / 2}
              position={[x - 0.08, 0.031, 1.21]}
              renderOrder={-8}
            >
              <planeGeometry args={[3.9, 2.46]} />
              <meshBasicMaterial
                map={map}
                color={tint}
                opacity={dark ? 0.22 : 0.27}
                transparent
                depthWrite={false}
                toneMapped={false}
                blending={AdditiveBlending}
              />
            </mesh>
            <mesh
              rotation-x={-Math.PI / 2}
              position={[x - 0.15, 0.034, 1.39]}
              renderOrder={-7}
            >
              <planeGeometry args={[2.48, 0.55]} />
              <meshBasicMaterial
                map={map}
                color={gleam}
                opacity={dark ? 0.12 : 0.17}
                transparent
                depthWrite={false}
                toneMapped={false}
                blending={AdditiveBlending}
              />
            </mesh>
          </group>
        );
      })}
      <mesh
        rotation-x={-Math.PI / 2}
        position={[-4.63, 0.039, 0.92]}
        renderOrder={-6}
      >
        <planeGeometry args={[1.65, 2.06]} />
        <meshBasicMaterial
          map={map}
          color={palette.outlet}
          opacity={0.25}
          transparent
          depthWrite={false}
          toneMapped={false}
          blending={AdditiveBlending}
        />
      </mesh>
      <mesh
        rotation-x={-Math.PI / 2}
        position={[4.39, 0.039, 0.9]}
        renderOrder={-6}
      >
        <planeGeometry args={[2.16, 2.38]} />
        <meshBasicMaterial
          map={map}
          color={palette.inlet}
          opacity={0.15}
          transparent
          depthWrite={false}
          toneMapped={false}
          blending={AdditiveBlending}
        />
      </mesh>
    </>
  );
}
