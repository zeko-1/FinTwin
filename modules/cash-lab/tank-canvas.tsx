"use client";

import { Line } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect } from "react";
import { OrthographicCamera } from "three";
import { FlowPipe, TankGlass } from "./tank-glass";
import { WATER_BASE, WATER_H } from "./tank-liquid";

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
      <ambientLight intensity={1.6} color="#fff3e3" />
      <directionalLight position={[2, 5, 4]} intensity={2.45} color="#fff3da" />
      <directionalLight
        position={[-4, 2.5, -4]}
        intensity={1.1}
        color="#a4bed8"
      />
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.045, 0]}>
        <planeGeometry args={[9.86, 2.8]} />
        <meshStandardMaterial color="#392720" roughness={0.95} />
      </mesh>
      <FlowPipe inlet />
      <FlowPipe inlet={false} />
      <TankGlass
        x={first}
        fill={tested}
        color="#9a4b53"
        highlight="#d68d91"
        reducedMotion={reducedMotion}
      />
      <TankGlass
        x={-first}
        fill={alternative}
        color="#6087a7"
        highlight="#a9cfe8"
        reducedMotion={reducedMotion}
      />
      <Line
        points={[
          [-3.25, y, 0.88],
          [3.25, y, 0.88],
        ]}
        color="#f5efc6"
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
