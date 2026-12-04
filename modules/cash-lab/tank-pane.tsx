import { useLayoutEffect, useState } from "react";
import { Color, DoubleSide } from "three";

const vertexShader = /* glsl */ `
  varying vec2 paneUV;
  varying vec3 paneNormal;
  void main() {
    paneUV = uv;
    paneNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 tint;
  uniform vec3 gleam;
  uniform float transparency;
  varying vec2 paneUV;
  varying vec3 paneNormal;

  float softbox(float x, float center, float width) {
    float dist = (x - center) / width;
    return exp(-dist * dist);
  }

  void main() {
    // All panes use one orthographic view. The steep side reflects more of the
    // studio lights, but still lets the tinted water show through.
    float facing = abs(normalize(paneNormal).z);
    float fresnel = pow(1.0 - facing, 2.3);
    vec2 edgeDistance = min(paneUV, 1.0 - paneUV);
    float bevel = 1.0 - smoothstep(0.0, 0.022, min(edgeDistance.x, edgeDistance.y));
    float sweep = paneUV.x + 0.035 * paneUV.y;
    float falloff = smoothstep(0.02, 0.27, paneUV.y) * (1.0 - 0.26 * paneUV.y);
    float bounced = softbox(sweep, 0.15, 0.068) * falloff;
    float strip = softbox(sweep, 0.91, 0.018) * falloff;
    float reflected = (0.13 + 0.28 * fresnel) * bounced + 0.28 * strip + 0.32 * bevel;
    float alpha = clamp(transparency + fresnel * 0.035 + reflected, 0.0, 0.54);
    gl_FragColor = vec4(mix(tint * 0.34, gleam, clamp(0.26 + reflected * 1.8, 0.0, 0.98)), alpha);
    #include <colorspace_fragment>
  }
`;

// A UV highlight reads as glass in front of the CSS backing without a second
// scene render, and keeps the middle of each tank translucent at low levels.
export function TankPane({
  tint,
  gleam,
  transparency,
}: {
  tint: string;
  gleam: string;
  transparency: number;
}) {
  const [uniforms] = useState(() => ({
    tint: { value: new Color(tint) },
    gleam: { value: new Color(gleam) },
    transparency: { value: transparency },
  }));
  useLayoutEffect(() => {
    uniforms.tint.value.set(tint);
    uniforms.gleam.value.set(gleam);
    uniforms.transparency.value = transparency;
  }, [tint, gleam, transparency, uniforms]);

  return (
    <shaderMaterial
      uniforms={uniforms}
      vertexShader={vertexShader}
      fragmentShader={fragmentShader}
      toneMapped={false}
      side={DoubleSide}
      transparent
      depthWrite={false}
    />
  );
}
