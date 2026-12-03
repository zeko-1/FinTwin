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
const EYES = [-0.03, 0.43].map((x, index) => {
  const y = index === 0 ? 0.275 : 0.29;
  return new Vector3(x, y, Math.sqrt(1 - x * x - y * y));
});

function makeBody() {
  const geometry = new SphereGeometry(1, 44, 32);
  const position = geometry.getAttribute("position");
  if (position instanceof BufferAttribute) position.setUsage(DynamicDrawUsage);
  const rest = new Float32Array(position.array);
  const colors = new Float32Array(rest.length);
  const pearl = new Color("#e5e7f8");
  const crown = new Color("#bbd7fb");
  const rose = new Color("#f7afcc");
  const cyan = new Color("#5bc9e8");
  const tint = new Color();
  const point = new Vector3();

  for (let i = 0; i < position.count; i++) {
    const x = rest[i * 3];
    const y = rest[i * 3 + 1];
    const z = rest[i * 3 + 2];
    tint
      .copy(pearl)
      .lerp(crown, Math.max(0, y) * 0.68)
      .lerp(rose, 0.81 * Math.exp(-3 * ((x + 0.61) ** 2 + (y + 0.23) ** 2)))
      .lerp(cyan, 0.89 * Math.exp(-2.4 * ((x - 0.58) ** 2 + (y + 0.48) ** 2)));
    tint.toArray(colors, i * 3);
    sampleFinDroplet(x, y, z, 0, 0, null, point);
    position.setXYZ(i, point.x, point.y, point.z);
  }
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  // Include the traveling edges as well as the resting body in hover ray hits.
  if (geometry.boundingSphere) geometry.boundingSphere.radius += 0.4;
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
          transparent
          opacity={0.96}
          // Preserve layered highlights while some of the page shows through.
          transmission={0.37}
          thickness={0.72}
          attenuationColor="#d5ebf8"
          attenuationDistance={2.8}
          roughness={0.17}
          ior={1.35}
          clearcoat={1}
          clearcoatRoughness={0.16}
          iridescence={0.13}
          iridescenceIOR={1.32}
          envMapIntensity={0.85}
        />
      </mesh>
      {[leftEye, rightEye].map((eye, index) => (
        <mesh key={index} ref={eye}>
          <sphereGeometry args={[1, 20, 12]} />
          <meshPhysicalMaterial
            color="#0b1020"
            roughness={0.17}
            metalness={0}
            clearcoat={0.72}
            envMapIntensity={0.45}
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
      <ambientLight color="#f1f4ff" intensity={0.76} />
      <directionalLight
        color="#fff4fa"
        position={[-3.3, 3.5, 4.6]}
        intensity={1.08}
      />
      <directionalLight
        color="#c3edff"
        position={[3.6, 1.25, -2.4]}
        intensity={0.95}
      />
      <Environment frames={1} resolution={64} environmentIntensity={0.78}>
        <Lightformer
          intensity={2.05}
          color="#fff9ff"
          position={[-2.65, 3.35, 3.3]}
          target={[0, 0.1, 0]}
          scale={[2.6, 1.25, 1]}
        />
        <Lightformer
          intensity={1.65}
          color="#bcf2ff"
          position={[3.3, 0.55, -0.3]}
          target={[0, 0, 0]}
          scale={[1.25, 3.45, 1]}
        />
        <Lightformer
          intensity={0.65}
          color="#ffd9ea"
          position={[-2.7, -2.75, 2.6]}
          target={[0, 0, 0]}
          scale={[2.3, 1.25, 1]}
        />
      </Environment>
      <FinDroplet {...props} />
    </Canvas>
  );
}
