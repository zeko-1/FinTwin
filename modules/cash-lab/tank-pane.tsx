import { useLayoutEffect, useState } from "react";
import { Color, DoubleSide } from "three";

const vertexShader = /* glsl */ `
  varying vec2 paneUV;
  varying vec3 paneNormal;
  varying vec3 paneView;
  void main() {
    paneUV = uv;
    paneNormal = normalize(normalMatrix * normal);
    vec4 cameraPosition = modelViewMatrix * vec4(position, 1.0);
    paneView = -cameraPosition.xyz;
    gl_Position = projectionMatrix * cameraPosition;
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 tint;
  uniform vec3 gleam;
  uniform float transparency;
  varying vec2 paneUV;
  varying vec3 paneNormal;
  varying vec3 paneView;
  void main() {
    float facing = abs(dot(normalize(paneNormal), normalize(paneView)));
    float fresnel = pow(1.0 - clamp(facing, 0.0, 1.0), 3.4);
    vec2 boxEdge = abs(paneUV * 2.0 - 1.0);
    float edge = max(pow(boxEdge.x, 16.0), pow(boxEdge.y, 22.0));
    float sweep = paneUV.x + 0.24 * paneUV.y + 0.045 * sin(paneUV.y * 3.14);
    float broad = exp(-pow(abs(sweep - 0.61) / 0.19, 2.0));
    float highlight = exp(-pow(abs(sweep - 0.41) / 0.055, 2.0));
    float reflection = clamp(0.22 * edge + broad * 0.15 + highlight * 0.11 + fresnel * 0.28, 0.0, 0.65);
    gl_FragColor = vec4(mix(tint, gleam, reflection), transparency + edge * 0.12 + fresnel * 0.11 + reflection * 0.20);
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
