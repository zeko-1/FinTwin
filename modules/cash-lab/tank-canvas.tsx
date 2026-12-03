"use client";

import { Line, RoundedBox } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useSyncExternalStore } from "react";
import { OrthographicCamera } from "three";
import { FlowPipe, TankGlass } from "./tank-glass";
import { WATER_BASE, WATER_H } from "./tank-liquid";
import {
  initialTankAppearance,
  observeTankAppearance,
  readTankAppearance,
  tankPalette,
} from "./tank-palette";

export default function TankCanvas({
  tested,
  alternative,
  reserve,
  rtl,
  reducedMotion,
  onReady,
  onUnavailable,
}: {
  tested: number;
  alternative: number;
  reserve: number;
  rtl: boolean;
  reducedMotion: boolean;
  onReady: () => void;
  onUnavailable: () => void;
}) {
  const appearance = useSyncExternalStore(
    observeTankAppearance,
    readTankAppearance,
    initialTankAppearance,
  );
  const palette = tankPalette[appearance];
  const first = rtl ? 1.55 : -1.55;
  const y = WATER_BASE + WATER_H * reserve;

  return (
    <Canvas
      orthographic
      camera={{ position: [0, 3.9, 10], near: 0.1, far: 35 }}
      dpr={[1, 1.65]}
      gl={{ alpha: true, antialias: true }}
    >
      <TankViewport {...{ onReady, onUnavailable }} />
      <ambientLight
        intensity={appearance === "dark" ? 1.38 : 1.12}
        color="#d9edff"
      />
      <directionalLight position={[2, 5, 4]} intensity={2.1} color="#f1f9ff" />
      <directionalLight
        position={[-4, 2.5, -4]}
        intensity={1.1}
        color="#8ec3fa"
      />
      <RoundedBox
        args={[9.75, 0.14, 2.76]}
        radius={0.068}
        smoothness={4}
        position-y={-0.025}
      >
        <meshPhysicalMaterial
          color={palette.floor}
          roughness={0.48}
          clearcoat={0.62}
          clearcoatRoughness={0.27}
          transparent
          opacity={0.72}
          depthWrite={false}
        />
      </RoundedBox>
      <FlowPipe inlet color={palette.inlet} />
      <FlowPipe inlet={false} color={palette.outlet} />
      <TankGlass
        x={first}
        fill={tested}
        palette={palette}
        {...palette.tested}
        reducedMotion={reducedMotion}
      />
      <TankGlass
        x={-first}
        fill={alternative}
        palette={palette}
        {...palette.alternative}
        reducedMotion={reducedMotion}
      />
      <Line
        points={[
          [-3.25, y, 0.88],
          [3.25, y, 0.88],
        ]}
        color={palette.reserve}
        dashed
        dashSize={0.16}
        gapSize={0.095}
        lineWidth={1.8}
        depthTest={false}
        transparent
        opacity={0.98}
        renderOrder={9}
      />
    </Canvas>
  );
}

function TankViewport({
  onReady,
  onUnavailable,
}: {
  onReady: () => void;
  onUnavailable: () => void;
}) {
  const { width, height } = useThree((state) => state.size);
  const camera = useThree((state) => state.camera);
  const canvas = useThree((state) => state.gl.domElement);

  useLayoutEffect(() => {
    if (camera instanceof OrthographicCamera) {
      camera.zoom = Math.min(width / 10.6, height / 3.55);
      camera.lookAt(0, 1.31, 0);
      camera.updateProjectionMatrix();
    }
  }, [camera, width, height]);

  useEffect(() => {
    canvas.addEventListener("webglcontextlost", onUnavailable);
    onReady();
    return () => canvas.removeEventListener("webglcontextlost", onUnavailable);
  }, [canvas, onReady, onUnavailable]);

  return null;
}
