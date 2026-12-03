import { useLayoutEffect, useState } from "react";
import { Color, DoubleSide } from "three";

const vertexShader = /* glsl */ `
  varying vec2 paneUV;
  void main() {
    paneUV = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 tint;
  uniform vec3 gleam;
  uniform float transparency;
  varying vec2 paneUV;
  void main() {
    vec2 rimDistance = abs(paneUV * 2.0 - 1.0);
    float edge = max(pow(rimDistance.x, 9.0), pow(rimDistance.y, 20.0));
    float diagonal = paneUV.x + 0.41 * paneUV.y;
    float softVeil = exp(-pow(abs(diagonal - 0.54) * 6.7, 2.0));
    float reflection = exp(-pow(abs(diagonal - 0.43) * 32.0, 2.0));
    float shine = min(1.0, edge * 0.64 + softVeil * 0.26 + reflection * 0.17);
    gl_FragColor = vec4(mix(tint, gleam, shine), transparency + shine * 0.16);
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
