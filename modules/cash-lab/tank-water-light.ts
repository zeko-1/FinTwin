// The water remains a transparent volume, with inexpensive highlights rather
// than a second scene render for refraction, bloom or full fluid physics.
export const waterVertex = /* glsl */ `
  varying vec2 waterUV;
  varying vec3 waterNormal;
  void main() {
    waterUV = uv;
    waterNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const waterWalls = /* glsl */ `
  uniform vec3 tint;
  uniform vec3 edgeTint;
  uniform float time;
  varying vec2 waterUV;
  varying vec3 waterNormal;

  void main() {
    float y = waterUV.y;
    float u = waterUV.x * 4.0;
    float grazing = 1.0 - abs(normalize(waterNormal).z);
    float corner = pow(abs(fract(u) * 2.0 - 1.0), 15.0);
    float foot = exp(-15.0 * y);
    float lip = exp(-29.0 * (1.0 - y));
    float wave = 0.5 + 0.5 * sin(u * 8.0 + cos(u * 21.0 - time * 1.4) + y * 24.0);
    float light = foot * (0.35 + 0.44 * pow(wave, 2.0)) + lip * 0.75;
    light += corner * 0.18 + grazing * 0.14;
    float alpha = 0.4 + grazing * 0.12 + light * 0.39;
    vec3 glow = mix(edgeTint, vec3(1.0), max(foot * 0.15, lip * 0.29));
    vec3 color = mix(tint * (0.59 + 0.28 * y), glow, clamp(light, 0.0, 0.96));
    gl_FragColor = vec4(color, min(0.91, alpha));
    #include <colorspace_fragment>
  }
`;

export const waterSurface = /* glsl */ `
  uniform vec3 tint;
  uniform vec3 edgeTint;
  uniform float time;
  varying vec2 waterUV;
  varying vec3 waterNormal;

  void main() {
    vec2 p = waterUV;
    vec3 n = normalize(waterNormal);
    float fresnel = pow(1.0 - max(0.0, n.z), 4.0);
    float specular = pow(max(0.0, dot(n, normalize(vec3(-0.20, 0.95, 0.26)))), 13.0);
    float bends = sin(p.x * 9.0 + p.y * 2.0 - time * 1.85);
    float crossWave = 0.45 * sin(p.x * 21.0 + p.y * 5.0 + time * 1.25);
    float phase = p.y * 12.0 - p.x * 3.0 + 1.35 * bends + crossWave + time * 1.63;
    float wave = 0.5 + 0.5 * cos(phase);
    float shimmer = smoothstep(0.48, 1.0, wave);
    float caustic = smoothstep(0.89, 1.0, wave);
    vec2 margin = min(p, 1.0 - p);
    float edge = 1.0 - smoothstep(0.0, 0.077, min(margin.x, margin.y));
    float light = 0.17 + 0.16 * fresnel + 0.12 * specular + 0.34 * shimmer + 0.31 * edge;
    vec3 glow = mix(edgeTint, vec3(1.0), 0.13 * edge + 0.23 * caustic);
    vec3 color = mix(tint * 0.94, glow, clamp(light, 0.0, 1.0));
    gl_FragColor = vec4(color, clamp(0.67 + 0.14 * shimmer + 0.14 * edge, 0.0, 0.96));
    #include <colorspace_fragment>
  }
`;
