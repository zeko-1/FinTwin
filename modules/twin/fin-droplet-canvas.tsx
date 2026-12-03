"use client";

import { Environment, Lightformer } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  BufferAttribute,
  Color,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Raycaster,
  SphereGeometry,
  Triangle,
  Vector2,
  Vector3,
  type Group,
  type Intersection,
  type Mesh,
} from "three";
import {
  FIN_RIPPLE_SECONDS,
  sampleFinDroplet,
  type FinRipple,
} from "./fin-droplet-motion";

type FinPointer = { x: number; y: number; inside: boolean };

export type FinDropletSceneProps = {
  pointer: { current: FinPointer };
  listening: boolean;
  reducedMotion: boolean;
  visible: boolean;
  onReady: () => void;
  onUnavailable: () => void;
};

const FRONT = new Vector3(0, 0, 1);
const EYES = [-0.18, 0.355].map((x, index) => {
  const y = index === 0 ? 0.245 : 0.26;
  return new Vector3(x, y, Math.sqrt(1 - x * x - y * y));
});

function makeBody() {
  const geometry = new SphereGeometry(1, 44, 32);
  const position = geometry.getAttribute("position");
  if (position instanceof BufferAttribute) position.setUsage(DynamicDrawUsage);
  const rest = new Float32Array(position.array);
  const colors = new Float32Array(rest.length);
  const glass = new Color("#bcdefa");
  const ice = new Color("#e5f4ff");
  const blue = new Color("#438edb");
  const water = new Color("#78c4ef");
  const tint = new Color();
  const point = new Vector3();

  for (let i = 0; i < position.count; i++) {
    const x = rest[i * 3];
    const y = rest[i * 3 + 1];
    const z = rest[i * 3 + 2];
    tint
      .copy(glass)
      .lerp(ice, Math.max(0, y) * 0.72)
      .lerp(water, 0.56 * Math.exp(-3.2 * ((x + 0.52) ** 2 + (y + 0.14) ** 2)))
      .lerp(blue, 0.75 * Math.exp(-2.5 * ((x - 0.5) ** 2 + (y + 0.6) ** 2)));
    tint.toArray(colors, i * 3);
    sampleFinDroplet(x, y, z, 0, 0, null, point);
    position.setXYZ(i, point.x, point.y, point.z);
  }
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  if (geometry.boundingSphere) geometry.boundingSphere.radius += 0.24;
  return { geometry, position, rest };
}

function FinDroplet({
  pointer,
  listening,
  reducedMotion,
  visible,
  onReady,
  onUnavailable,
}: FinDropletSceneProps) {
  const pose = useRef<Group>(null);
  const body = useRef<Mesh>(null);
  const leftEye = useRef<Mesh>(null);
  const rightEye = useRef<Mesh>(null);
  const clock = useRef({ time: 0, lastPaint: -1, pulseAt: -2, listening: 0 });
  const lastPointer = useRef({ x: 2, y: 2, inside: false });
  const pulse = useRef<FinRipple | null>(null);
  const rendered = useRef(false);
  const readyFrame = useRef(0);
  const gl = useThree((state) => state.gl);
  const camera = useThree((state) => state.camera);
  const surface = useMemo(makeBody, []);

  const hit = useMemo(
    () => ({
      ray: new Raycaster(),
      coords: new Vector2(),
      results: [] as Intersection[],
      vertex: new Vector3(),
      weights: new Vector3(),
      local: new Vector3(),
      normal: new Vector3(),
      triangle: new Triangle(),
    }),
    [],
  );

  useEffect(() => {
    const element = gl.domElement;
    function lost(event: Event) {
      event.preventDefault();
      onUnavailable();
    }
    element.addEventListener("webglcontextlost", lost);
    return () => {
      element.removeEventListener("webglcontextlost", lost);
      window.cancelAnimationFrame(readyFrame.current);
      rendered.current = false;
    };
  }, [gl, onUnavailable]);
  useEffect(() => () => surface.geometry.dispose(), [surface]);

  useFrame(({ size }, delta) => {
    const group = pose.current;
    const shell = body.current;
    if (!group || !shell || !size.width || !size.height) return;

    const clockState = clock.current;
    const moving = visible && !reducedMotion;
    const step = Math.min(delta, 0.045);
    if (moving) clockState.time += step;
    const t = reducedMotion ? 0 : clockState.time;
    const idleSignal = listening && !reducedMotion ? 1 : 0;
    clockState.listening = reducedMotion
      ? 0
      : clockState.listening +
        (idleSignal - clockState.listening) * (1 - Math.exp(-step * 7));
    group.position.y = Math.sin(t * 1.52) * 0.032;
    group.rotation.y = -0.13 + Math.sin(t * 0.91) * 0.076;
    group.rotation.z = Math.sin(t * 1.2) * 0.023;

    const mouse = pointer.current;
    const prior = lastPointer.current;
    const moved =
      mouse.inside &&
      (!prior.inside ||
        Math.hypot(mouse.x - prior.x, mouse.y - prior.y) > 0.018);
    if (!mouse.inside) prior.inside = false;
    if (moving && moved && t - clockState.pulseAt > 0.085) {
      const travelled = prior.inside
        ? Math.hypot(mouse.x - prior.x, mouse.y - prior.y)
        : 0.25;
      Object.assign(prior, mouse);
      group.updateMatrixWorld(true);
      hit.coords.set(mouse.x, mouse.y);
      hit.ray.setFromCamera(hit.coords, camera);
      hit.results.length = 0;
      const intersection = hit.ray.intersectObject(
        shell,
        false,
        hit.results,
      )[0];
      const face = intersection?.face;
      if (face && intersection) {
        hit.triangle.a.fromBufferAttribute(surface.position, face.a);
        hit.triangle.b.fromBufferAttribute(surface.position, face.b);
        hit.triangle.c.fromBufferAttribute(surface.position, face.c);
        shell.worldToLocal(hit.local.copy(intersection.point));
        if (hit.triangle.getBarycoord(hit.local, hit.weights)) {
          hit.normal
            .fromArray(surface.rest, face.a * 3)
            .multiplyScalar(hit.weights.x)
            .addScaledVector(
              hit.vertex.fromArray(surface.rest, face.b * 3),
              hit.weights.y,
            )
            .addScaledVector(
              hit.vertex.fromArray(surface.rest, face.c * 3),
              hit.weights.z,
            )
            .normalize();
          pulse.current = {
            x: hit.normal.x,
            y: hit.normal.y,
            z: hit.normal.z,
            age: 0,
            strength: Math.min(1, 0.64 + travelled * 1.7),
          };
          clockState.pulseAt = t;
        }
      }
    }

    const ripple = pulse.current;
    if (reducedMotion || (ripple && ripple.age > FIN_RIPPLE_SECONDS))
      pulse.current = null;
    else if (moving && ripple) ripple.age += step;

    if (
      reducedMotion
        ? clockState.lastPaint !== 0
        : t - clockState.lastPaint >= 1 / 34
    ) {
      clockState.lastPaint = t;
      for (let i = 0; i < surface.position.count; i++) {
        const offset = i * 3;
        sampleFinDroplet(
          surface.rest[offset],
          surface.rest[offset + 1],
          surface.rest[offset + 2],
          t,
          clockState.listening,
          pulse.current,
          hit.vertex,
        );
        surface.position.setXYZ(i, hit.vertex.x, hit.vertex.y, hit.vertex.z);
      }
      surface.position.needsUpdate = true;
      surface.geometry.computeVertexNormals();

      const blinkTime = (t + 1.72) % 5.25;
      const blink =
        reducedMotion || blinkTime >= 0.24
          ? 1
          : 1 - 0.88 * Math.sin((blinkTime / 0.24) * Math.PI);
      [leftEye.current, rightEye.current].forEach((eye, index) => {
        if (!eye) return;
        const n = EYES[index];
        sampleFinDroplet(
          n.x,
          n.y,
          n.z,
          t,
          clockState.listening,
          pulse.current,
          eye.position,
        );
        eye.position.addScaledVector(n, 0.012);
        eye.quaternion.setFromUnitVectors(FRONT, n);
        eye.scale.set(0.088, 0.133 * blink, 0.031);
      });
    }

    if (!rendered.current) {
      rendered.current = true;
      // Let the current WebGL draw finish before replacing the fallback art.
      readyFrame.current = window.requestAnimationFrame(onReady);
    }
  });

  return (
    <group ref={pose}>
      <mesh ref={body} geometry={surface.geometry}>
        <meshPhysicalMaterial
          vertexColors
          roughness={0.24}
          ior={1.333}
          clearcoat={0.88}
          clearcoatRoughness={0.23}
          envMapIntensity={0.6}
        />
      </mesh>
      {[leftEye, rightEye].map((eye, index) => (
        <mesh key={index} ref={eye}>
          <sphereGeometry args={[1, 20, 12]} />
          <meshPhysicalMaterial
            color="#10283f"
            roughness={0.28}
            metalness={0}
            clearcoat={0.38}
            envMapIntensity={0.3}
          />
        </mesh>
      ))}
    </group>
  );
}

export default function FinDropletCanvas(props: FinDropletSceneProps) {
  return (
    <Canvas
      // Fiber otherwise enables hit testing on its inner wrapper. The native
      // microphone button receives clicks, and its parent tracks pointer ripples.
      style={{ pointerEvents: "none" }}
      camera={{ position: [0, 0.11, 4.18], fov: 36, near: 0.1, far: 20 }}
      dpr={[1, 1.5]}
      frameloop={props.visible && !props.reducedMotion ? "always" : "demand"}
      gl={{ alpha: true, antialias: true, powerPreference: "low-power" }}
    >
      <ambientLight color="#ecf6ff" intensity={0.85} />
      <directionalLight
        color="#f8fcff"
        position={[-3.3, 3.5, 4.6]}
        intensity={1.3}
      />
      <directionalLight
        color="#aecfff"
        position={[3.6, 1.25, -2.4]}
        intensity={0.95}
      />
      <Environment frames={1} resolution={64} environmentIntensity={0.68}>
        <Lightformer
          intensity={1.6}
          color="#f4faff"
          position={[-3.5, 2.3, 3.3]}
          target={[0, 0.1, 0]}
          scale={[1.4, 2.7, 1]}
        />
        <Lightformer
          intensity={0.85}
          color="#b9daff"
          position={[3.3, 0.55, -0.8]}
          target={[0, 0, 0]}
          scale={[1.15, 3, 1]}
        />
      </Environment>
      <FinDroplet {...props} />
    </Canvas>
  );
}
