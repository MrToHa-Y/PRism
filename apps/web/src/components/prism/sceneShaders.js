export const quadVertex = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const noise = `
float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}
`

export const beamFragment = `
uniform vec3 uColor;
uniform vec3 uColorEnd;
uniform float uThickness;
uniform float uWidth;
uniform float uLength;
uniform float uIntensity;
uniform float uReveal;
uniform float uTime;
uniform float uHalo;
uniform float uStartLevel;
uniform float uEndLevel;
uniform float uFadeIn;
uniform float uPulse;
uniform float uSeed;
uniform float uDashed;
uniform float uShimmer;
varying vec2 vUv;
${noise}
void main() {
  float x = vUv.x;
  float along = x * uLength;
  float d = abs(vUv.y - 0.5) * uWidth;
  float t = max(uThickness, 1.0);
  float reveal = 1.0 - smoothstep(uReveal - 0.025, uReveal + 0.0005, x);
  if (uDashed > 0.5) {
    float dash = step(fract(along / 8.0), 0.42);
    float line = 1.0 - smoothstep(0.45, 1.25, d);
    float dashLevel = mix(1.0, 0.55, smoothstep(0.6, 1.0, x)) * smoothstep(0.0, 0.04, x);
    vec3 dashColor = vec3(0.12) * dash * line * dashLevel * reveal * uIntensity;
    gl_FragColor = vec4(dashColor, 1.0);
    return;
  }
  float solid = 1.0 - smoothstep(t * 0.5 - 0.7, t * 0.5 + 0.7, d);
  float hot = exp(-pow(d / (t * 0.2 + 0.55), 2.0));
  float spread = t * 1.15 + 4.0;
  vec3 fringe = vec3(exp(-d / (spread * 1.18)), exp(-d / spread), exp(-d / (spread * 0.84)));
  float level = mix(uStartLevel, uEndLevel, smoothstep(0.0, 1.0, x)) * smoothstep(0.0, uFadeIn, x);
  float shimmer = 1.0 + uShimmer * (0.6 * sin(along * 0.043 - uTime * 1.6 + uSeed) + 0.4 * sin(along * 0.11 + uTime * 0.9 + uSeed * 2.0));
  float front = exp(-abs(x - uReveal) * 38.0) * (1.0 - step(0.999, uReveal)) * 0.9;
  vec3 color = mix(uColor, uColorEnd, x);
  vec3 body = color * solid * 0.82 + mix(color, vec3(1.0), 0.65) * hot * solid * 0.55;
  vec3 halo = color * fringe * 0.42 * uHalo;
  float energy = level * shimmer * uIntensity * (1.0 + uPulse * 0.9);
  vec3 result = (body + halo) * energy * reveal + color * front * (solid + fringe.g * 0.5) * uIntensity;
  result += (hash(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) / 255.0;
  gl_FragColor = vec4(max(result, vec3(0.0)), 1.0);
}
`

export const flareFragment = `
uniform vec3 uColor;
uniform float uIntensity;
uniform float uRadius;
uniform vec2 uSize;
uniform float uStreak;
uniform float uTime;
varying vec2 vUv;
${noise}
void main() {
  vec2 p = (vUv - 0.5) * uSize;
  float r = length(p) / uRadius;
  float spot = exp(-r * r * 4.0) * 0.85 + exp(-r * 2.4) * 0.3;
  float streak = exp(-abs(p.y) / (uRadius * 0.045)) * exp(-abs(p.x) / (uRadius * 1.6)) * uStreak;
  vec3 hot = mix(uColor, vec3(1.0), exp(-r * r * 14.0));
  vec3 result = hot * (spot + streak) * uIntensity;
  result += (hash(gl_FragCoord.xy + fract(uTime) * 37.0) - 0.5) / 255.0;
  gl_FragColor = vec4(max(result, vec3(0.0)), 1.0);
}
`
