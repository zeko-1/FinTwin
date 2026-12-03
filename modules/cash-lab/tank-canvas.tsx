"use client";

import { Environment, Lightformer, Line } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useSyncExternalStore } from "react";
import { OrthographicCamera } from "three";
import { FlowPipe } from "./tank-flow";
import { TankGlass } from "./tank-glass";
import { TankGround } from "./tank-ground";
import {
  initialTankAppearance,
  observeTankAppearance,
  readTankAppearance,
  tankPalette,
} from "./tank-palette";
import {
  CAMERA_POSITION,
  CAMERA_TARGET_Y,
  reserveGuide,
  tankCenters,
  tankSceneZoom,
} from "./tank-scene-layout";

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
  const centers = tankCenters(rtl);
  const guide = reserveGuide(reserve);

  return (
    <Canvas
      orthographic
      camera={{ position: [...CAMERA_POSITION], near: 0.1, far: 35 }}
      dpr={[1, 1.65]}
      gl={{ alpha: true, antialias: true }}
    >
      <TankViewport {...{ onReady, onUnavailable }} />
      <Environment resolution={128} frames={1} environmentIntensity={0.7}>
        <Lightformer
          intensity={1.85}
          color="#f3efe6"
          position={[-3.8, 3.2, 4.2]}
          target={[0, 1.6, 0]}
          scale={[0.72, 5.2, 1]}
        />
        <Lightformer
          intensity={1.45}
          color="#afc6cc"
          position={[4.2, 3.1, -2.2]}
          target={[0, 1.52, 0]}
          scale={[1.05, 4.8, 1]}
        />
        <Lightformer
          intensity={1.35}
          color="#f3efe6"
          position={[0, 5.4, 0.6]}
          target={[0, 1, 0]}
          scale={[6, 1.65, 1]}
        />
      </Environment>
      <ambientLight
        intensity={appearance === "dark" ? 0.9 : 1}
        color="#e2ebe1"
      />
      <directionalLight position={[2, 5, 4]} intensity={1.35} color="#f3efe6" />
      <directionalLight
        position={[-4, 2.5, -4]}
        intensity={0.72}
        color="#bb8e68"
      />
      <TankGround
        palette={palette}
        testedX={centers.tested}
        dark={appearance === "dark"}
      />
      <FlowPipe inlet color={palette.inlet} reducedMotion={reducedMotion} />
      <FlowPipe
        inlet={false}
        color={palette.outlet}
        reducedMotion={reducedMotion}
      />
      <TankGlass
        x={centers.tested}
        fill={tested}
        palette={palette}
        {...palette.tested}
        reducedMotion={reducedMotion}
      />
      <TankGlass
        x={centers.alternative}
        fill={alternative}
        palette={palette}
        {...palette.alternative}
        reducedMotion={reducedMotion}
      />
      <Line
        points={guide}
        color={palette.reserve}
        dashed
        dashSize={0.16}
        gapSize={0.095}
        lineWidth={2}
        depthTest={false}
        transparent
        opacity={0.98}
        renderOrder={9}
      />
      <mesh position={guide[0]} renderOrder={10}>
        <sphereGeometry args={[0.035, 10, 8]} />
        <meshBasicMaterial
          color={palette.reserve}
          toneMapped={false}
          depthTest={false}
          transparent
        />
      </mesh>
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
    if (camera instanceof OrthographicCamera && width > 0 && height > 0) {
      camera.zoom = tankSceneZoom(width, height);
      camera.lookAt(0, CAMERA_TARGET_Y, 0);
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
