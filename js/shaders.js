/* Les murs respirent — GLSL sources.
 * Every scene is a full-screen fragment shader prefixed with COMMON.
 * Scene uniforms: uRes, uTime, uP (scene-local progress, in chapters), uI (trip intensity),
 * uMouse (0..1), uFlavor (0 psilocybe → 1 LSD), uAudio (low, mid, high, level), uBreath, uPhase.
 */
(function () {
  'use strict';
  const TB = (window.TB = window.TB || {});

  const VS = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

  const COMMON = `#version 300 es
precision highp float;
precision highp int;
#define PI 3.14159265359
#define TAU 6.28318530718
uniform vec2 uRes;
uniform float uTime;
uniform float uP;
uniform float uI;
uniform vec2 uMouse;
uniform float uFlavor;
uniform vec4 uAudio;
uniform float uBreath;
uniform float uPhase;
out vec4 fragColor;

mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}
float gnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = dot(hash22(i) * 2.0 - 1.0, f);
  float b = dot(hash22(i + vec2(1.0, 0.0)) * 2.0 - 1.0, f - vec2(1.0, 0.0));
  float c = dot(hash22(i + vec2(0.0, 1.0)) * 2.0 - 1.0, f - vec2(0.0, 1.0));
  float d = dot(hash22(i + vec2(1.0, 1.0)) * 2.0 - 1.0, f - vec2(1.0, 1.0));
  return 1.4 * mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) {
    s += a * gnoise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1;
    a *= 0.5;
  }
  return s;
}
const vec3 PSI[6] = vec3[6](
  vec3(0.106, 0.063, 0.208), vec3(0.380, 0.170, 0.560), vec3(0.090, 0.640, 0.610),
  vec3(0.720, 0.800, 0.300), vec3(0.900, 0.640, 0.230), vec3(0.720, 0.230, 0.380));
const vec3 LSD[6] = vec3[6](
  vec3(0.250, 0.050, 0.660), vec3(1.000, 0.120, 0.700), vec3(1.000, 0.540, 0.000),
  vec3(0.960, 1.000, 0.230), vec3(0.000, 0.900, 1.000), vec3(0.150, 0.300, 1.000));
vec3 pal(float t) {
  t = fract(t) * 6.0;
  int i = min(int(t), 5);
  int j = i == 5 ? 0 : i + 1;
  float f = t - float(i);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(PSI[i], PSI[j], f), mix(LSD[i], LSD[j], f), uFlavor);
}
vec3 irid(float t) { return 0.5 + 0.5 * cos(TAU * (t + vec3(0.0, 0.33, 0.67))); }
vec2 screenUV() { return (gl_FragCoord.xy - 0.5 * uRes) / uRes.y; }
vec2 mouseUV() { return (uMouse - 0.5) * vec2(uRes.x / uRes.y, 1.0); }
`;

  const scenes = {};

  /* ── I–II · Les murs respirent — a 70s wallpaper in a dim room that slowly comes alive ── */
  scenes.walls = `
vec3 retro(int k) {
  vec3 a, b;
  if (k == 0)      { a = vec3(0.92, 0.85, 0.72); b = vec3(1.00, 0.93, 0.88); }
  else if (k == 1) { a = vec3(0.85, 0.60, 0.20); b = vec3(1.00, 0.45, 0.68); }
  else if (k == 2) { a = vec3(0.46, 0.45, 0.16); b = vec3(1.00, 0.55, 0.14); }
  else if (k == 3) { a = vec3(0.34, 0.21, 0.12); b = vec3(0.86, 0.20, 0.32); }
  else             { a = vec3(0.64, 0.29, 0.15); b = vec3(0.40, 0.17, 0.56); }
  return mix(a, b, uFlavor);
}
void main() {
  vec2 uv = screenUV();
  float t = uTime;
  float reveal = smoothstep(0.0, 1.15, uP);
  float breathe = smoothstep(0.5, 1.3, uP);
  float melt = smoothstep(1.25, 2.0, uP);
  vec2 m = mouseUV();

  vec2 p = uv;
  float md = length(p - m);
  p -= (p - m) * 0.22 * exp(-md * md * 6.0) * breathe;          // the wall bulges under your gaze
  p *= 1.0 - uBreath * 0.05 * breathe;                           // inhale / exhale
  p += breathe * 0.03 * vec2(fbm(p * 1.2 + t * 0.035), fbm(p * 1.2 + 5.1 - t * 0.035));
  p = rot(melt * 0.15 * sin(t * 0.1)) * p;

  vec2 g = p * 3.0;
  vec2 fa = fract(g) - 0.5;
  vec2 ida = floor(g);
  float da = length(fa);
  vec2 fb = fract(g + 0.5) - 0.5;
  vec2 idb = floor(g + 0.5) + 57.0;
  float db = length(fb);
  bool useA = da < 0.5;
  vec2 f = useA ? fa : fb;
  vec2 id = useA ? ida : idb;
  float d = useA ? da : db;
  float h = hash12(id);

  d *= 1.0 + 0.12 * breathe * sin(t * 0.8 + h * TAU);
  float ang = atan(f.y, f.x);
  float rings = d * 8.0 - uPhase + melt * 0.85 * sin(ang * 6.0 + d * 7.0 + t * 0.7 * (h > 0.5 ? 1.0 : -1.0));
  float k = floor(rings);
  float fr = fract(rings);
  float aa = clamp(fwidth(rings), 0.001, 0.5) * 1.5;
  float edge = smoothstep(0.0, aa, fr) * smoothstep(0.0, aa, 1.0 - fr);
  int ki = int(mod(k + (useA ? 0.0 : 2.0), 5.0));
  vec3 col = mix(retro(ki), pal(k * 0.11 + h * 0.25 + t * 0.02), clamp(melt * 0.9 + breathe * 0.12, 0.0, 1.0));
  col *= mix(0.42, 1.0, edge);

  vec2 lp = uv - vec2(-0.35, 0.28);
  float lamp = exp(-dot(lp, lp) * 2.2);
  col *= mix(0.035 + 0.17 * lamp, 0.45 + 0.6 * lamp, reveal);
  col *= 0.9 + 0.1 * gnoise(gl_FragCoord.xy * 0.4);
  col *= 1.0 + 0.15 * uAudio.x * breathe;
  fragColor = vec4(col, 1.0);
}`;

  /* ── III · Synesthésie — triple domain-warped marbling, oil-slick iridescence ── */
  scenes.marble = `
void main() {
  vec2 uv = screenUV();
  float t = uTime * 0.1;
  vec2 m = mouseUV();
  float md = length(uv - m);
  uv = m + rot(1.3 * exp(-md * 2.8) * (0.7 + 0.3 * sin(uTime * 0.37))) * (uv - m);   // whirlpool under the cursor
  vec2 p = uv * 1.4;
  vec2 q = vec2(fbm(p + vec2(t, -0.7 * t)), fbm(p + vec2(5.2, 1.3) - 0.8 * t));
  vec2 r = vec2(fbm(p + 3.0 * q + vec2(1.7, 9.2) + 1.15 * t), fbm(p + 3.0 * q + vec2(8.3, 2.8) - t));
  float f = fbm(p + 3.0 * r + 0.4 * uAudio.y);
  float hue = f * 0.85 + length(q) * 0.5 + dot(r, r) * 0.16 + uTime * 0.02;
  vec3 col = pal(hue);
  float lines = 0.5 + 0.5 * sin((f + length(r) * 0.6) * 46.0);
  col *= 0.8 + 0.2 * lines;
  float ridge = smoothstep(0.5, 0.95, 1.0 - abs(f) * 2.2);
  col = mix(col, irid(hue * 2.0 + 0.15), 0.22 * ridge);
  float sh = clamp(0.5 + (dFdx(f) - dFdy(f)) * uRes.y * 0.06, 0.0, 1.0);
  col *= 0.72 + 0.55 * sh;
  col *= 0.5 + 0.7 * smoothstep(-0.55, 0.65, f);
  col *= 1.0 + 0.2 * uAudio.x;
  fragColor = vec4(col, 1.0);
}`;

  /* ── IV · Géométrie sacrée — log-polar mandala: an infinite bloom of peacock-eyed petals ── */
  scenes.mandala = `
float vesica(vec2 q, float R, float o) { return max(length(q - vec2(-o, 0.0)), length(q - vec2(o, 0.0))) - R; }
float flower(vec2 p, float R) {
  float d = abs(length(p) - R * 3.0);
  for (int i = -2; i <= 2; i++) {
    for (int j = -2; j <= 2; j++) {
      if (abs(i + j) > 2) continue;
      vec2 c = R * (float(i) * vec2(1.0, 0.0) + float(j) * vec2(0.5, 0.8660254));
      d = min(d, abs(length(p - c) - R));
    }
  }
  return d;
}
void main() {
  vec2 uv = screenUV();
  float t = uTime;
  vec2 m = mouseUV();
  uv -= m * 0.05;
  float r = max(length(uv), 1e-4);
  float a = atan(uv.y, uv.x) + t * 0.018;
  float N = uFlavor > 0.5 ? 16.0 : 12.0;
  float K = N / TAU;
  // conformal log-polar grid: every ring is the previous one, scaled — an endless bloom outward
  vec2 v = vec2(a * K, log(r) * K - t * 0.2 - uP * 0.6);
  float ring = floor(v.y);
  float odd = mod(ring, 2.0);
  v.x += 0.5 * odd + t * 0.035 * (odd * 2.0 - 1.0);
  vec2 q = fract(v) - 0.5;
  float aa = fwidth(v.y) * 1.3 + 0.004;
  float hr = hash12(vec2(ring, 3.0));
  float br = 1.0 + 0.05 * sin(t * 0.9 + ring * 0.7) + 0.05 * uAudio.x + 0.03 * uBreath;

  float dp = vesica(q, 0.56 * br, 0.30);
  float inPet = smoothstep(aa, -aa, dp);
  float doc = length(q - vec2(0.0, 0.07));
  float dgem = length(vec2(abs(q.x) - 0.5, q.y));
  float hue = ring * 0.085 + t * 0.02 + hr * 0.1;
  vec3 gold = mix(vec3(1.0, 0.8, 0.45), vec3(0.85, 0.95, 1.0), uFlavor);

  vec3 col = pal(hue + 0.5) * 0.08;
  col = mix(col, pal(hue) * (0.3 + 0.6 * smoothstep(0.0, -0.32, dp)), inPet);
  // peacock-eye ocellus: colour disc, dark pupil, golden rim
  col = mix(col, pal(hue + 0.33) * 0.95, smoothstep(0.125 + aa, 0.125 - aa, doc) * inPet);
  col = mix(col, pal(hue + 0.62) * 0.18, smoothstep(0.055 + aa, 0.055 - aa, doc) * inPet);
  col = mix(col, gold, smoothstep(0.016 + aa, 0.0, abs(doc - 0.125)) * inPet * 0.9);
  // outline + inset outline + central vein
  float ln = smoothstep(0.012 + aa, 0.0, abs(dp));
  ln += 0.55 * smoothstep(0.008 + aa, 0.0, abs(dp + 0.075)) * inPet;
  ln += 0.45 * smoothstep(0.006 + aa, 0.0, abs(q.x)) * smoothstep(-0.02, -0.09, dp) * step(0.125, doc);
  col = mix(col, gold, clamp(ln, 0.0, 1.0) * 0.85);
  // jewels between petals
  col = mix(col, pal(hue + 0.15) * 1.15 + 0.08, smoothstep(0.07 + aa, 0.07 - aa, dgem));
  col = mix(col, gold, smoothstep(0.012 + aa, 0.0, abs(dgem - 0.07)) * 0.8);

  float fl = flower(rot(-t * 0.015) * uv, 0.17);
  float w = fwidth(fl) * 1.4 + 0.0015;
  float lines = smoothstep(w, 0.0, fl) * 0.9 + exp(-fl * 70.0) * 0.3;
  col += gold * lines * smoothstep(0.1, 0.5, uP) * 0.35;

  // bindu — the centre point everything grows out of
  vec3 core = pal(t * 0.05 + 0.5) * 1.3 + 0.25;
  col = mix(col, core, smoothstep(0.075, 0.0, r));
  col += core * exp(-r * 14.0) * 0.5;
  col *= mix(0.45, 1.0, smoothstep(1.3, 0.4, r));
  fragColor = vec4(col, 1.0);
}`;

  /* ── V · Le tunnel — an infinite corridor lined with blinking eyes that follow you ── */
  scenes.tunnel = `
vec3 eyeCol(vec2 q, vec2 look, float open, float h, float dil, float aa, out float mask, out float rim) {
  float x = q.x / 0.42;
  float lid = 0.22 * open * max(1.0 - x * x, 0.0);
  float inside = lid - abs(q.y);
  mask = smoothstep(-aa, aa, inside) * step(abs(x), 1.0);
  rim = smoothstep(0.03 + aa, 0.0, abs(inside)) * smoothstep(1.08, 0.9, abs(x));
  vec2 dq = q - look * 0.075;
  float ir = length(dq);
  float irisR = 0.135;
  float pupilR = 0.035 + 0.055 * dil;
  float ia = atan(dq.y, dq.x);
  vec3 iris = pal(h * 0.8 + uTime * 0.015 + ir * 2.0);
  iris *= 0.75 + 0.35 * sin(ia * 26.0 + h * 40.0) * smoothstep(pupilR, irisR, ir);
  iris *= mix(1.0, 0.45, smoothstep(irisR * 0.7, irisR, ir));
  vec3 scl = mix(vec3(0.96, 0.9, 0.84), vec3(0.97, 0.95, 1.0), uFlavor);
  scl *= 0.7 + 0.3 * smoothstep(0.0, 0.16, inside);
  scl = mix(scl, vec3(0.9, 0.45, 0.45), 0.25 * smoothstep(0.55, 1.0, abs(x)));
  vec3 col = mix(scl, iris, smoothstep(irisR + aa, irisR - aa, ir));
  col = mix(col, vec3(0.02, 0.01, 0.03), smoothstep(pupilR + aa, pupilR - aa, ir));
  col += 0.9 * smoothstep(0.028, 0.008, length(dq - vec2(-0.045, 0.045)));
  return col;
}
void main() {
  vec2 uv = screenUV();
  float t = uTime;
  vec2 m = mouseUV();
  vec2 ctr = 0.1 * vec2(sin(t * 0.21), cos(t * 0.17)) + m * 0.12;
  vec2 p = uv - ctr;
  float r = max(length(p), 1e-3);
  float a = atan(p.y, p.x);
  const float N = 9.0;
  float depth = 1.0 / r;
  float travel = t * 0.85 + 1.6 * sin(t * 0.13) + uP * 3.0;     // time folds: faster, slower, faster
  float tw = a + 0.35 * sin(depth * 0.22 - t * 0.35);
  float ty = depth * N / TAU * 0.75 + travel;
  vec2 tuv = vec2(tw / TAU * N, ty);
  tuv.x += 0.5 * mod(floor(tuv.y), 2.0);
  vec2 cell = floor(tuv);
  vec2 q = fract(tuv) - 0.5;
  float h = hash12(vec2(mod(cell.x, N), cell.y) + 13.0);

  vec2 radial = p / r;
  vec2 tang = vec2(-radial.y, radial.x);
  vec2 toM = m - uv;
  vec2 look = vec2(dot(toM, tang), -dot(toM, radial));
  look /= length(look) + 0.2;

  float period = 4.0 + h * 7.0;
  float lt = mod(t + h * 37.0, period);
  float blink = clamp(abs(lt - 0.16) / 0.16, 0.0, 1.0);
  float wake = smoothstep(-0.15, 0.22, uP - h * 0.12);
  float dil = clamp(0.25 + 0.6 * smoothstep(0.3, 0.95, uP) + 0.4 * uAudio.x, 0.0, 1.0);
  float aa = max(fwidth(ty), 1e-4) * 1.5;

  float mask, rim;
  vec3 eye = eyeCol(q, look, blink * wake, h, dil, aa, mask, rim);
  vec3 wall = pal(h * 0.3 + depth * 0.015 + t * 0.02 + 0.5) * 0.3;
  wall *= 0.65 + 0.35 * sin(length(q * vec2(1.0, 1.7)) * 38.0 - t * 1.5);
  vec3 col = mix(wall, eye, mask);
  col = mix(col, vec3(0.03, 0.015, 0.04), rim * 0.85);

  float fogT = smoothstep(3.5, 13.0, depth);
  vec3 core = mix(pal(t * 0.04 + 0.2), vec3(1.0, 0.97, 0.92), 0.55);
  col = mix(col, core * 1.1, fogT);
  col *= smoothstep(0.6, 1.6, depth) * 0.45 + 0.55;
  col += core * exp(-r * 18.0) * 0.6;
  fragColor = vec4(col, 1.0);
}`;

  /* ── VI · Le pic — flight through an infinite inversion fractal (carved corridor) ── */
  scenes.fractal = `
float gS;
vec4 gTrap;
float apollo(vec3 p) {
  float scale = 1.0;
  vec4 trap = vec4(1e3);
  for (int i = 0; i < 7; i++) {
    p = -1.0 + 2.0 * fract(0.5 * p + 0.5);
    float r2 = dot(p, p);
    trap = min(trap, vec4(abs(p), r2));
    float k = gS / max(r2, 1e-5);
    p *= k;
    scale *= k;
  }
  gTrap = trap;
  return 0.25 * abs(p.y) / scale;
}
vec3 path(float z) { return vec3(0.32 * sin(z * 0.41) + 0.12 * sin(z * 1.1), 0.22 * cos(z * 0.33), z); }
float map(vec3 p) {
  float d = apollo(p);
  float tube = 0.16 - length(p.xy - path(p.z).xy);
  return max(d, tube);
}
vec3 calcNormal(vec3 p, float t) {
  float e = 0.0004 * (1.0 + t);
  const vec2 k = vec2(1.0, -1.0);
  return normalize(k.xyy * map(p + k.xyy * e) + k.yyx * map(p + k.yyx * e) +
                   k.yxy * map(p + k.yxy * e) + k.xxx * map(p + k.xxx * e));
}
void main() {
  vec2 uv = screenUV();
  gS = 1.1 + 0.12 * sin(uTime * 0.045);
  float z = uTime * 0.16 + uP * 2.2;
  vec3 ro = path(z);
  vec3 ta = path(z + 0.7);
  vec3 fw = normalize(ta - ro);
  float roll = 0.35 * sin(uTime * 0.07) + (uMouse.x - 0.5) * 0.8;
  vec3 up = vec3(sin(roll), cos(roll), 0.0);
  vec3 rt = normalize(cross(fw, up));
  vec3 vu = cross(rt, fw);
  vec3 rd = normalize(uv.x * rt + uv.y * vu + 1.25 * fw);

  float t = 0.01, glow = 0.0, steps = 0.0;
  bool hit = false;
  for (int i = 0; i < 100; i++) {
    vec3 p = ro + rd * t;
    float d = map(p);
    glow += 0.012 / (1.0 + d * d * 4000.0);
    if (d < 0.0005 * t) { hit = true; break; }
    t += d * 0.85;
    steps += 1.0;
    if (t > 5.0) break;
  }
  float whiteout = smoothstep(0.62, 1.0, uP);
  vec3 fogCol = mix(pal(uTime * 0.03 + 0.62) * 0.18, vec3(0.95, 0.92, 0.87), whiteout);
  vec3 col = fogCol;
  if (hit) {
    vec3 p = ro + rd * t;
    vec3 n = calcNormal(p, t);
    apollo(p);
    vec4 tr = gTrap;
    float hue = tr.w * 0.55 + tr.y * 0.4 + uTime * 0.02;
    vec3 base = pal(hue);
    float dif = clamp(dot(n, normalize(vec3(0.5, 0.8, -0.2))), 0.0, 1.0);
    float fre = pow(1.0 - clamp(dot(n, -rd), 0.0, 1.0), 3.0);
    float ao = clamp(1.0 - steps / 100.0, 0.0, 1.0);
    ao *= ao;
    col = base * (0.18 + 0.9 * dif) * (0.35 + 0.65 * ao);
    col += irid(fre * 0.7 + hue) * fre * 0.55;
    col += base * exp(-tr.w * 6.0) * 0.6;
    col = mix(col, fogCol, 1.0 - exp(-t * 0.55));
  }
  col += glow * pal(uTime * 0.04 + 0.3) * 0.9;
  col = mix(col, vec3(0.95, 0.92, 0.87), whiteout * 0.6);
  fragColor = vec4(col, 1.0);
}`;

  /* ── VII · Dissolution — white light, interference, the self as drifting motes ── */
  scenes.light = `
void main() {
  vec2 uv = screenUV();
  float t = uTime;
  float r = length(uv);
  vec2 s1 = 0.32 * vec2(cos(t * 0.09), sin(t * 0.11));
  vec2 s2 = 0.32 * vec2(cos(t * 0.07 + 2.0), sin(t * 0.08 + 1.0));
  float w = sin(length(uv - s1) * 34.0 - t * 1.1) + sin(length(uv - s2) * 34.0 - t * 1.1);
  float soft = fbm(uv * 1.5 + t * 0.03);
  float a = atan(uv.y, uv.x);
  vec3 base = mix(vec3(0.94, 0.9, 0.84), vec3(0.9, 0.92, 0.96), uFlavor);
  vec3 col = mix(base, irid(w * 0.09 + r * 0.7 - t * 0.04 + soft * 0.4), 0.22 + 0.08 * w);
  float rays = pow(0.5 + 0.5 * sin(a * 9.0 + t * 0.15 + soft * 2.0), 6.0) * smoothstep(1.2, 0.1, r);
  col = mix(col, pal(t * 0.03 + a * 0.16) * 0.5 + 0.55, rays * 0.18);
  col = mix(col, base * 1.04, smoothstep(0.55, 0.0, r) * 0.45);
  float motes = 0.0;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    vec2 g = uv * (7.0 + fi * 5.0) + vec2(fi * 3.7 + sin(t * 0.2 + fi) * 0.4, -t * (0.22 + fi * 0.1));
    vec2 id = floor(g);
    vec2 f = fract(g) - 0.5;
    vec2 o = hash22(id + fi * 17.0) - 0.5;
    float d = length(f - o * 0.7);
    float tw = 0.5 + 0.5 * sin(t * 1.7 + hash12(id) * 30.0);
    motes += smoothstep(0.09 - fi * 0.015, 0.0, d) * tw * (0.8 - fi * 0.2) * step(0.35, hash12(id + 5.0));
  }
  col = mix(col, pal(t * 0.05 + r * 0.8) * 0.75, clamp(motes, 0.0, 1.0) * 0.55);
  col *= 0.95 + 0.05 * uBreath;
  fragColor = vec4(col, 1.0);
}`;

  /* ── VIII · Mycélium — renders the physarum trail map (or a procedural fallback) ── */
  scenes.mycelium = `
uniform sampler2D uTrail;
uniform float uSim;
void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float v;
  if (uSim > 0.5) {
    v = texture(uTrail, uv).r;
  } else {
    vec2 p = screenUV() * 3.0;
    float n = 0.0, a = 0.6;
    for (int i = 0; i < 4; i++) {
      n += a * (1.0 - abs(gnoise(p + uTime * 0.02 * float(i + 1))));
      p = p * 2.03 + 1.3;
      a *= 0.5;
    }
    v = pow(max(n - 0.55, 0.0) * 2.5, 3.0) * 20.0 * smoothstep(-0.2, 0.4, uP);
  }
  float g = log(1.0 + v * 0.5);
  vec3 bg = mix(vec3(0.018, 0.012, 0.035), vec3(0.008, 0.0, 0.025), uFlavor);
  vec3 col = bg + pal(0.1 + g * 0.15 + uTime * 0.01) * smoothstep(0.12, 1.9, g) * 1.15;
  col += vec3(1.0, 0.95, 0.85) * smoothstep(2.3, 3.8, g) * 0.5;
  fragColor = vec4(col, 1.0);
}`;

  /* ── IX–X · Redescente / Intégration — dawn over the hills, spores in the light ── */
  scenes.dawn = `
float sdBox(vec2 p, vec2 b) { vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
float sdSeg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }
float sdMushroom(vec2 p) {
  float bend = 0.05 * p.y * p.y;
  float stem = sdBox(p - vec2(bend, 0.3), vec2(0.075 + 0.04 * clamp(0.25 - p.y, 0.0, 1.0), 0.3));
  vec2 c = (p - vec2(bend, 0.56)) / vec2(0.4, 0.42);
  float cap = max((length(c) - 1.0) * 0.36, 0.58 - p.y + 0.05 * (c.x * c.x));
  return min(stem, cap);
}
float sdBike(vec2 p, float spin) {
  const float R = 0.3;
  vec2 w1 = vec2(-0.5, R), w2 = vec2(0.5, R);
  float d = min(abs(length(p - w1) - R), abs(length(p - w2) - R));
  for (int i = 0; i < 3; i++) {
    float a = spin + float(i) * 1.0471976;
    vec2 s = vec2(cos(a), sin(a)) * R;
    d = min(d, sdSeg(p, w1 - s, w1 + s));
    d = min(d, sdSeg(p, w2 - s, w2 + s));
  }
  vec2 bb = vec2(-0.05, R), st = vec2(-0.17, R + 0.48), hd = vec2(0.36, R + 0.46);
  d = min(d, sdSeg(p, w1, bb));
  d = min(d, sdSeg(p, bb, st));
  d = min(d, sdSeg(p, st - vec2(0.0, 0.06), w1));
  d = min(d, sdSeg(p, st - vec2(0.0, 0.06), hd - vec2(0.0, 0.04)));
  d = min(d, sdSeg(p, bb, hd - vec2(0.0, 0.08)));
  d = min(d, sdSeg(p, hd, w2));
  d = min(d, sdSeg(p, hd, hd + vec2(-0.12, 0.1)));
  d = min(d, sdSeg(p, st + vec2(-0.1, 0.0), st + vec2(0.06, 0.0)));
  return d - 0.035;
}
float hillH(float x, float i) {
  return -0.12 - i * 0.085 + 0.045 * sin(x * (1.3 + i * 0.6) + i * 2.3) + 0.022 * sin(x * (3.1 + i) + i * 5.1) + 0.012 * gnoise(vec2(x * 4.0, i * 7.0));
}
void main() {
  vec2 p = screenUV();
  float t = uTime;
  float asp = uRes.x / uRes.y;
  float rise = smoothstep(-0.2, 1.7, uP);
  float haze = 1.0 - 0.7 * smoothstep(0.0, 1.8, uP);
  p.x += 0.006 * haze * sin(p.y * 24.0 + t * 0.8);
  p.y += 0.004 * haze * sin(p.x * 18.0 - t * 0.6);

  vec3 zen = mix(vec3(0.04, 0.05, 0.16), vec3(0.30, 0.45, 0.74), rise);
  vec3 mid = mix(vec3(0.30, 0.14, 0.34), vec3(0.95, 0.66, 0.66), rise);
  vec3 hor = mix(vec3(0.85, 0.38, 0.30), vec3(1.00, 0.86, 0.64), rise);
  mid = mix(mid, mid.bgr * vec3(1.0, 0.85, 1.1), uFlavor * 0.35);
  vec3 col = mix(hor, mid, smoothstep(-0.16, 0.1, p.y));
  col = mix(col, zen, smoothstep(0.05, 0.5, p.y));

  vec2 sg = p * 60.0;
  vec2 cs = floor(sg);
  vec2 so = hash22(cs) * 0.7 + 0.15;
  float star = smoothstep(0.09, 0.0, length(fract(sg) - so)) * step(0.88, hash12(cs + 9.0));
  star *= 0.55 + 0.45 * sin(t * 1.8 + hash12(cs + 3.0) * 40.0);
  col += star * (1.0 - smoothstep(0.0, 0.7, rise)) * smoothstep(-0.05, 0.3, p.y) * 0.9;

  vec2 sp = vec2(asp * 0.3, mix(-0.34, 0.12, rise));
  float sd = length(p - sp);
  vec3 sunC = mix(vec3(1.0, 0.55, 0.3), vec3(1.0, 0.93, 0.78), rise);
  col += sunC * exp(-sd * 5.0) * 0.55;
  col = mix(col, sunC * 1.15, smoothstep(0.075, 0.07, sd));

  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float hy = hillH(p.x + fi * 1.7, fi);
    vec3 hc = mix(col, mix(vec3(0.10, 0.06, 0.16), vec3(0.20, 0.17, 0.32), rise), 0.55 + fi * 0.22);
    float aa = fwidth(p.y) * 1.5;
    col = mix(col, hc, smoothstep(hy + aa, hy - aa, p.y));
  }
  vec3 sil = mix(vec3(0.05, 0.03, 0.08), vec3(0.12, 0.10, 0.2), rise);
  float px = 1.5 / uRes.y;
  if (uFlavor < 0.5) {
    for (int i = 0; i < 5; i++) {
      float fi = float(i);
      float x = -0.62 + fi * 0.13 + (fi > 2.0 ? 0.55 : 0.0);
      float s = 0.05 + 0.03 * fract(fi * 0.618);
      vec2 base = vec2(x, hillH(x + 3.4, 2.0) - 0.01);
      vec2 q = rot(0.06 * sin(t * 0.6 + fi)) * (p - base) / s;
      col = mix(col, sil, smoothstep(px / s, 0.0, sdMushroom(q)));
    }
  } else {
    float bx = -0.75 + clamp(uP, 0.0, 2.0) * 0.55;
    float by = hillH(bx + 3.4, 2.0);
    float slope = (hillH(bx + 3.41, 2.0) - hillH(bx + 3.39, 2.0)) / 0.02;
    float s = 0.075;
    vec2 q = rot(-atan(slope)) * (p - vec2(bx, by - 0.004)) / s;
    col = mix(col, sil, smoothstep(px / s, 0.0, sdBike(q, -bx / (s * 0.3))));
  }

  float sp2 = 0.0;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    vec2 g = p * (6.0 + fi * 4.0) + vec2(sin(t * 0.1 + fi) * 0.5, -t * (0.12 + fi * 0.05));
    vec2 id = floor(g);
    vec2 f = fract(g) - 0.5;
    vec2 o = hash22(id + fi * 7.0) - 0.5;
    float d = length(f - o * 0.6);
    sp2 += smoothstep(0.06, 0.0, d) * (0.5 + 0.5 * sin(t * 1.5 + hash12(id) * 20.0)) * (0.7 - fi * 0.18);
  }
  col += sp2 * mix(vec3(1.0, 0.8, 0.5), vec3(0.8, 0.9, 1.0), uFlavor) * (0.25 + 0.4 * rise);
  fragColor = vec4(col, 1.0);
}`;

  /* ── Composite — scene crossfade (liquid melt), tracers, chromatic aberration, ripples ── */
  const composite = COMMON + `
uniform sampler2D uA;
uniform sampler2D uB;
uniform sampler2D uPrev;
uniform float uMix;
uniform float uFeedback;
uniform float uChroma;
uniform float uWarp;
uniform float uDt;
uniform vec2 uCursor;
uniform float uCursorOn;
uniform vec4 uRip[8];

vec3 hueShift(vec3 c, float a) {
  const vec3 k = vec3(0.57735027);
  float ca = cos(a);
  return c * ca + cross(k, c) * sin(a) + k * dot(k, c) * (1.0 - ca);
}
void main() {
  vec2 uv0 = gl_FragCoord.xy / uRes;
  vec2 asp = vec2(uRes.x / uRes.y, 1.0);
  float t = uTime;
  vec2 uv = uv0;
  uv += vec2(gnoise(uv * 2.2 + vec2(0.0, t * 0.06)), gnoise(uv * 2.2 + vec2(4.3, -t * 0.05))) * 0.014 * uWarp;

  for (int i = 0; i < 8; i++) {
    vec4 r = uRip[i];
    if (r.w <= 0.0) continue;
    vec2 d = (uv - r.xy) * asp;
    float dist = length(d);
    float front = r.z * 0.55;
    float ring = exp(-pow((dist - front) * 9.0, 2.0)) * exp(-r.z * 0.8) * r.w;
    uv -= (d / max(dist, 1e-4)) / asp * ring * 0.035 * sin((dist - front) * 40.0);
  }

  float mask = uMix;
  if (uMix > 0.0 && uMix < 1.0) {
    float n = gnoise(uv * 3.0 + t * 0.15) * 0.5 + 0.5;
    float lb = dot(texture(uB, uv).rgb, vec3(0.299, 0.587, 0.114));
    float f = clamp(n * 0.65 + lb * 0.35, 0.0, 1.0);
    mask = smoothstep(f - 0.15, f + 0.15, uMix * 1.3 - 0.15);
  }
  vec2 o1 = (uv - 0.5) * uChroma * 0.010;
  vec3 a = vec3(0.0), b = vec3(0.0);
  if (mask < 1.0) a = vec3(texture(uA, uv + o1).r, texture(uA, uv).g, texture(uA, uv - o1).b);
  if (mask > 0.0) b = vec3(texture(uB, uv + o1).r, texture(uB, uv).g, texture(uB, uv - o1).b);
  vec3 col = mix(a, b, mask);
  col += mask * (1.0 - mask) * 4.0 * 0.3 * hueShift(vec3(1.0, 0.6, 0.3), t * 0.3);

  float fs = uDt * 60.0;
  vec2 fuv = (uv - 0.5) * pow(0.994 - 0.006 * uI, fs);
  fuv = rot(0.0025 * sin(t * 0.13) * uI * fs) * fuv + 0.5;
  vec3 prev = hueShift(texture(uPrev, fuv).rgb, 0.04 * uI * fs);
  vec3 trail = max(prev * pow(0.955 + 0.03 * uFeedback, fs) - 0.004 * fs, 0.0);
  col = mix(col, max(col, trail), uFeedback);

  vec2 dc = (uv0 - uCursor) * asp;
  col += exp(-dot(dc, dc) * 900.0) * uCursorOn * hueShift(vec3(1.0, 0.75, 0.45), t * 0.5) * 0.7;
  fragColor = vec4(col, 1.0);
}`;

  /* ── Present — bloom from mip levels, saturation, exposure, soft shoulder, vignette, grain ── */
  const present = `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform vec2 uRes;
uniform float uTime;
uniform float uBloom;
uniform float uSat;
uniform float uExposure;
uniform float uGrain;
out vec4 fragColor;
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
vec3 softClip(vec3 x) { vec3 e = max(x - 0.8, 0.0); return min(x, 0.8) + 0.2 * (1.0 - exp(-e / 0.2)); }
void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  vec3 col = texture(uTex, uv).rgb;
  vec3 b = textureLod(uTex, uv, 1.5).rgb * 0.30 + textureLod(uTex, uv, 3.0).rgb * 0.35 + textureLod(uTex, uv, 4.5).rgb * 0.35;
  col += b * b * uBloom * 1.2;
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(l), col, uSat);
  col = softClip(max(col * uExposure, 0.0));
  vec2 q = uv - 0.5;
  col *= 1.0 - dot(q * vec2(1.1, 1.0), q) * 0.75;
  col += (hash12(gl_FragCoord.xy + fract(uTime * 13.1) * 173.0) - 0.5) * uGrain;
  fragColor = vec4(col, 1.0);
}`;

  TB.SH = {
    VS: VS,
    COMMON: COMMON,
    names: Object.keys(scenes),
    scene: function (name) { return COMMON + scenes[name]; },
    composite: composite,
    present: present,
  };
})();
