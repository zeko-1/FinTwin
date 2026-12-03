"use client";

import { Environment, Lightformer } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";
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
  type MeshPhysicalMaterial,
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

function blendGlassOverPage(
  shader: Parameters<MeshPhysicalMaterial["onBeforeCompile"]>[0],
  flow: { value: number },
) {
  // The canvas sits above the DOM, so the clear centre is composited against
  // the real workspace. Broad curved reflection bands stay smooth at the rim.
  shader.uniforms.finFlowTime = flow;
  shader.fragmentShader = `uniform float finFlowTime;\n${shader.fragmentShader}`;
  shader.fragmentShader = shader.fragmentShader.replace(
    "#include <opaque_fragment>",
    `
      float finAngle = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
      float finRim = pow(1.0 - finAngle, 2.15);
      vec3 finGlint = totalSpecular;
      #ifdef USE_CLEARCOAT
        finGlint += (clearcoatSpecularDirect + clearcoatSpecularIndirect) * material.clearcoat;
      #endif
      float finReflect = smoothstep(0.07, 0.72, max(finGlint.r, max(finGlint.g, finGlint.b)));
      float finFold = normal.y * 0.55 + normal.x * 0.22
        + 0.12 * sin(normal.x * 3.15 + normal.z * 1.52 - finFlowTime * 0.78)
        + 0.055 * sin(normal.y * 4.3 + normal.x * 2.8 + finFlowTime * 0.51);
      float finSilver = exp(-pow(abs(finFold - 0.26) / 0.142, 2.0));
      float finAmber = exp(-pow(abs(finFold + 0.25) / 0.12, 2.0));
      float rimWeight = (0.22 + finRim * 0.78) * (0.72 + 0.28 * finAngle);
      outgoingLight +=
        vec3(0.075, 0.18, 0.21) * finRim +
        (vec3(0.27, 0.49, 0.52) * finSilver + vec3(0.42, 0.22, 0.095) * finAmber) * rimWeight;
      diffuseColor.a *= clamp(0.16 + finRim * 0.60 + 0.56 * finReflect
        + (finSilver * 0.22 + finAmber * 0.17) * rimWeight, 0.0, 0.94);
      #include <opaque_fragment>
    `,
  );
}

function polishLakeGlass(
  shader: Parameters<MeshPhysicalMaterial["onBeforeCompile"]>[0],
) {
  shader.fragmentShader = shader.fragmentShader.replace(
    "#include <opaque_fragment>",
    `
      float finFacing = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
      float finFresnel = pow(1.0 - finFacing, 3.1);
      outgoingLight += vec3(0.046, 0.096, 0.15) * finFresnel;
      #include <opaque_fragment>
    `,
  );
}

function makeBody() {
  const geometry = new SphereGeometry(1, 56, 40);
  const position = geometry.getAttribute("position");
  if (position instanceof BufferAttribute) position.setUsage(DynamicDrawUsage);
  const rest = new Float32Array(position.array);
  const colors = new Float32Array(rest.length);
  const lilac = new Color("#e9f1ea");
  const crown = new Color("#c5d9de");
  const rose = new Color("#b37a64");
  const cyan = new Color("#91bdba");
  const blue = new Color("#486d83");
  const tint = new Color();
  const point = new Vector3();

  for (let i = 0; i < position.count; i++) {
    const x = rest[i * 3];
    const y = rest[i * 3 + 1];
    const z = rest[i * 3 + 2];
    tint
      .copy(lilac)
      .lerp(crown, Math.max(0, y) * 0.77)
      .lerp(rose, 0.95 * Math.exp(-2.9 * ((x + 0.61) ** 2 + (y + 0.23) ** 2)))
      .lerp(cyan, 0.97 * Math.exp(-2.25 * ((x - 0.58) ** 2 + (y + 0.42) ** 2)))
      .lerp(blue, 0.36 * Math.exp(-4.4 * ((x - 0.42) ** 2 + (y + 0.85) ** 2)));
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

export function FinDroplet({
  pointer,
  listening,
  reducedMotion,
  visible,
  onReady,
  onUnavailable,
  clearGlass = false,
}: FinDropletSceneProps & { clearGlass?: boolean }) {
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
  const flow = useMemo(() => ({ value: 0 }), []);
  const prepareGlass = useCallback(
    (shader: Parameters<MeshPhysicalMaterial["onBeforeCompile"]>[0]) =>
      blendGlassOverPage(shader, flow),
    [flow],
  );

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

  useLayoutEffect(() => {
    const element = gl.domElement;
    const previousShaderError = gl.debug.onShaderError;
    const shaderError: NonNullable<typeof previousShaderError> = (...args) => {
      onUnavailable();
      previousShaderError?.(...args);
    };
    function lost(event: Event) {
      event.preventDefault();
      onUnavailable();
    }
    gl.debug.onShaderError = shaderError;
    element.addEventListener("webglcontextlost", lost);
    return () => {
      if (gl.debug.onShaderError === shaderError)
        gl.debug.onShaderError = previousShaderError;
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
    flow.value = t;
    const idleSignal = listening && !reducedMotion ? 1 : 0;
    clockState.listening = reducedMotion
      ? 0
      : clockState.listening +
        (idleSignal - clockState.listening) * (1 - Math.exp(-step * 7));
    group.position.y = Math.sin(t * (clearGlass ? 1.02 : 1.52)) * 0.032;
    const mouse = pointer.current;
    const tilt = moving && mouse.inside && !clearGlass;
    const ease = 1 - Math.exp(-step * 8);
    const targetYaw =
      -0.13 +
      Math.sin(t * 0.91) * (clearGlass ? 0.13 : 0.076) +
      (tilt ? mouse.x * 0.31 : 0);
    const targetPitch = tilt ? -mouse.y * 0.22 : 0;
    group.rotation.y += (targetYaw - group.rotation.y) * ease;
    group.rotation.x += (targetPitch - group.rotation.x) * ease;
    group.rotation.z =
      Math.sin(t * 1.2) * 0.023 + (tilt ? mouse.x * -0.025 : 0);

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
      reducedMotion || clearGlass
        ? clockState.lastPaint !== 0
        : t - clockState.lastPaint >= 1 / 34
    ) {
      clockState.lastPaint = clearGlass ? 0 : t;
      const shapeTime = clearGlass ? 0 : t;
      for (let i = 0; i < surface.position.count; i++) {
        const offset = i * 3;
        sampleFinDroplet(
          surface.rest[offset],
          surface.rest[offset + 1],
          surface.rest[offset + 2],
          shapeTime,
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
        reducedMotion || clearGlass || blinkTime >= 0.24
          ? 1
          : 1 - 0.88 * Math.sin((blinkTime / 0.24) * Math.PI);
      [leftEye.current, rightEye.current].forEach((eye, index) => {
        if (!eye) return;
        const n = EYES[index];
        sampleFinDroplet(
          n.x,
          n.y,
          n.z,
          shapeTime,
          clockState.listening,
          pulse.current,
          eye.position,
        );
        eye.position.addScaledVector(n, 0.012);
        eye.quaternion.setFromUnitVectors(FRONT, n);
        const eyeSize = clearGlass ? 0.86 : 0.76;
        eye.scale.set(0.088 * eyeSize, 0.133 * eyeSize * blink, 0.031);
      });
    }

    if (!rendered.current) {
      rendered.current = true;
      // Reveal the scene only after the first complete draw.
      readyFrame.current = window.requestAnimationFrame(onReady);
    }
  });

  return (
    <group ref={pose}>
      <mesh ref={body} geometry={surface.geometry}>
        {clearGlass ? (
          <meshPhysicalMaterial
            color="#f8fcff"
            roughness={0.09}
            transmission={1}
            thickness={0.63}
            ior={1.46}
            attenuationColor="#d6e7f2"
            attenuationDistance={7}
            clearcoat={0.38}
            clearcoatRoughness={0.065}
            envMapIntensity={1.28}
            emissive="#3288be"
            emissiveIntensity={0.16}
            onBeforeCompile={polishLakeGlass}
          />
        ) : (
          <meshPhysicalMaterial
            vertexColors
            transparent
            depthWrite
            onBeforeCompile={prepareGlass}
            roughness={0.13}
            ior={1.43}
            clearcoat={0.84}
            clearcoatRoughness={0.14}
            envMapIntensity={1.25}
          />
        )}
      </mesh>
      {[leftEye, rightEye].map((eye, index) => (
        <mesh key={index} ref={eye}>
          <sphereGeometry args={[1, 20, 12]} />
          <meshPhysicalMaterial
            color={clearGlass ? "#13283a" : "#102923"}
            roughness={0.17}
            metalness={0}
            clearcoat={0.72}
            envMapIntensity={0.45}
            transparent={clearGlass}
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
      dpr={[1, 1.75]}
      frameloop={props.visible && !props.reducedMotion ? "always" : "demand"}
      gl={{ alpha: true, antialias: true, powerPreference: "low-power" }}
    >
      <ambientLight color="#eff5ee" intensity={0.43} />
      <directionalLight
        color="#fff3df"
        position={[-3.3, 3.5, 4.6]}
        intensity={0.92}
      />
      <directionalLight
        color="#a6c9d6"
        position={[3.6, 1.25, -2.4]}
        intensity={0.95}
      />
      <Environment frames={1} resolution={96} environmentIntensity={0.78}>
        <Lightformer
          intensity={2.05}
          color="#fff8eb"
          position={[-2.65, 3.35, 3.3]}
          target={[0, 0.1, 0]}
          scale={[2.6, 1.25, 1]}
        />
        <Lightformer
          intensity={1.65}
          color="#91c1ca"
          position={[3.3, 0.55, -0.3]}
          target={[0, 0, 0]}
          scale={[1.25, 3.45, 1]}
        />
        <Lightformer
          intensity={0.65}
          color="#d49a70"
          position={[-2.7, -2.75, 2.6]}
          target={[0, 0, 0]}
          scale={[2.3, 1.25, 1]}
        />
      </Environment>
      <FinDroplet {...props} />
    </Canvas>
  );
}
