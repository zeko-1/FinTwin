"use client";

import { Environment, Lightformer, Line } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
} from "react";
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
      dpr={[1, 1.6]}
      gl={{ alpha: true, antialias: true }}
    >
      <TankViewport {...{ onReady, onUnavailable }} />
      <Environment resolution={128} frames={1} environmentIntensity={0.92}>
        <Lightformer
          intensity={2.25}
          color="#edf9f3"
          position={[-3.8, 3.2, 4.2]}
          target={[0, 1.6, 0]}
          scale={[0.64, 4.7, 1]}
        />
        <Lightformer
          intensity={2.7}
          color="#c4efff"
          position={[4.5, 3.1, -2.4]}
          target={[0, 1.52, 0]}
          scale={[0.5, 4.8, 1]}
        />
        <Lightformer
          intensity={2.1}
          color="#f4fbf8"
          position={[0, 5.4, -0.45]}
          target={[0, 1, 0]}
          scale={[6, 0.85, 1]}
        />
      </Environment>
      <ambientLight intensity={0.5} color="#dcebe4" />
      <directionalLight position={[2, 5, 4]} intensity={1.7} color="#eefbf5" />
      <directionalLight
        position={[-4, 2.5, -4]}
        intensity={0.76}
        color="#9bbfb4"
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
        color={appearance === "dark" ? palette.reserve : "#785704"}
        dashed
        dashSize={0.145}
        gapSize={0.087}
        lineWidth={appearance === "dark" ? 5 : 3.5}
        depthTest={false}
        depthWrite={false}
        toneMapped={false}
        transparent
        opacity={appearance === "dark" ? 0.15 : 0.64}
        renderOrder={8}
      />
      <Line
        points={guide}
        color={palette.reserve}
        dashed
        dashSize={0.145}
        gapSize={0.087}
        lineWidth={2}
        depthTest={false}
        depthWrite={false}
        toneMapped={false}
        transparent
        opacity={0.98}
        renderOrder={9}
      />
      <mesh position={guide[0]} renderOrder={10}>
        <sphereGeometry args={[0.048, 12, 8]} />
        <meshBasicMaterial
          color={palette.reserve}
          toneMapped={false}
          depthTest={false}
          depthWrite={false}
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
  const gl = useThree((state) => state.gl);
  const started = useRef(false);
  const hasRendered = useRef(false);

  useLayoutEffect(() => {
    if (camera instanceof OrthographicCamera && width > 0 && height > 0) {
      camera.zoom = tankSceneZoom(width, height);
      camera.lookAt(0, CAMERA_TARGET_Y, 0);
      camera.updateProjectionMatrix();
    }
  }, [camera, width, height]);

  useEffect(() => {
    const canvas = gl.domElement;
    const priorShaderError = gl.debug.onShaderError;
    gl.debug.onShaderError = (...args) => {
      priorShaderError?.(...args);
      onUnavailable();
    };
    canvas.addEventListener("webglcontextlost", onUnavailable);
    started.current = true;
    return () => {
      started.current = false;
      gl.debug.onShaderError = priorShaderError;
      canvas.removeEventListener("webglcontextlost", onUnavailable);
    };
  }, [gl, onUnavailable]);

  useFrame(() => {
    if (!started.current || !width || !height) return;
    if (hasRendered.current) {
      started.current = false;
      if (!gl.getContext().isContextLost()) onReady();
    } else {
      // useFrame runs before drawing. Reveal at the start of the next frame,
      // when both vessels and their initial liquid levels have been drawn.
      hasRendered.current = true;
    }
  });

  return null;
}
