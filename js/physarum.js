/* Les murs respirent — GPU physarum (slime-mould / mycelium) simulation.
 * Agents live in an RGBA32F texture (x, y, heading, seed). Each frame they sense the trail map,
 * steer, move, deposit (additive point sprites), then the trail diffuses and decays.
 * Agents start on small rings around a few "spores" and grow outward like fairy rings.
 */
(function () {
  'use strict';
  const TB = (window.TB = window.TB || {});

  const UPDATE = `#version 300 es
precision highp float;
uniform sampler2D uAgents;
uniform sampler2D uTrail;
uniform vec2 uSimRes;
uniform float uTime;
uniform vec4 uParams; // sensor angle, rotation angle, sensor distance, step
out vec4 o;
float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float sense(vec2 pos, float a) {
  return texture(uTrail, (pos + vec2(cos(a), sin(a)) * uParams.z) / uSimRes).r;
}
void main() {
  vec4 ag = texelFetch(uAgents, ivec2(gl_FragCoord.xy), 0);
  vec2 pos = ag.xy;
  float a = ag.z;
  float F = sense(pos, a);
  float L = sense(pos, a + uParams.x);
  float R = sense(pos, a - uParams.x);
  float rnd = hash(gl_FragCoord.xy + fract(uTime * 7.31) * 311.0);
  if (F >= L && F >= R) {
    a += (rnd - 0.5) * 0.3;
  } else if (F < L && F < R) {
    a += (rnd < 0.5 ? -1.0 : 1.0) * uParams.y;
  } else if (L > R) {
    a += uParams.y * (0.5 + 0.5 * rnd);
  } else {
    a -= uParams.y * (0.5 + 0.5 * rnd);
  }
  a = mod(a, 6.28318530718);
  pos = mod(pos + vec2(cos(a), sin(a)) * uParams.w, uSimRes);
  o = vec4(pos, a, ag.w);
}`;

  const DEPOSIT_VS = `#version 300 es
precision highp float;
uniform sampler2D uAgents;
uniform vec2 uSimRes;
uniform int uAW;
void main() {
  ivec2 c = ivec2(gl_VertexID % uAW, gl_VertexID / uAW);
  vec4 ag = texelFetch(uAgents, c, 0);
  gl_Position = vec4(ag.xy / uSimRes * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = 1.0;
}`;

  const DEPOSIT_FS = `#version 300 es
precision highp float;
uniform float uDeposit;
out vec4 o;
void main() { o = vec4(uDeposit, 0.0, 0.0, 1.0); }`;

  const DIFFUSE = `#version 300 es
precision highp float;
uniform sampler2D uTrail;
uniform vec2 uSimRes;
uniform float uDecay;
uniform vec4 uFood; // x, y (sim px), amount, radius
out vec4 o;
void main() {
  vec2 px = 1.0 / uSimRes;
  vec2 uv = gl_FragCoord.xy * px;
  float s = 0.0;
  for (int j = -1; j <= 1; j++)
    for (int i = -1; i <= 1; i++)
      s += texture(uTrail, uv + vec2(float(i), float(j)) * px).r;
  s = s / 9.0 * uDecay;
  vec2 d = gl_FragCoord.xy - uFood.xy;
  s += uFood.z * exp(-dot(d, d) / max(uFood.w * uFood.w, 1.0));
  o = vec4(s, 0.0, 0.0, 1.0);
}`;

  class Physarum {
    constructor(gl, opts) {
      this.gl = gl;
      this.aw = opts.aw;
      this.ah = opts.ah;
      this.ok = !!gl.getExtension('EXT_color_buffer_float');
      this.compiled = false;
      this.running = false;
      this.agents = null;
      this.trail = null;
      this.w = 0;
      this.h = 0;
    }

    compile() {
      if (!this.ok || this.compiled) return;
      const gl = this.gl, P = TB.GL.Program, VS = TB.SH.VS;
      try {
        this.pUpdate = new P(gl, VS, UPDATE, 'physarum-update');
        this.pDeposit = new P(gl, DEPOSIT_VS, DEPOSIT_FS, 'physarum-deposit');
        this.pDiffuse = new P(gl, VS, DIFFUSE, 'physarum-diffuse');
        this.vao = gl.createVertexArray();
        this.compiled = true;
      } catch (e) {
        console.error(e.message || e);
        this.ok = false;
      }
    }

    init(size) {
      const gl = this.gl;
      this.compile();
      if (!this.ok) return;
      this.dispose();
      const w = (this.w = size[0]);
      const h = (this.h = size[1]);
      const n = this.aw * this.ah;
      const data = new Float32Array(n * 4);
      const m = Math.min(w, h);
      const spores = [{ x: w * 0.5, y: h * 0.5, r: m * 0.045, wgt: 3 }];
      for (let i = 0; i < 4; i++) {
        const a = i * 1.5708 + 0.6 + Math.random() * 0.6;
        spores.push({
          x: w * 0.5 + Math.cos(a) * w * (0.26 + Math.random() * 0.12),
          y: h * 0.5 + Math.sin(a) * h * (0.24 + Math.random() * 0.1),
          r: m * (0.018 + Math.random() * 0.02),
          wgt: 1,
        });
      }
      const pool = [];
      spores.forEach((s) => { for (let k = 0; k < s.wgt; k++) pool.push(s); });
      for (let i = 0; i < n; i++) {
        let x, y;
        if (Math.random() < 0.6) {
          // the dormant network, everywhere
          x = Math.random() * w;
          y = Math.random() * h;
        } else {
          // dense spores that burst and dissolve into the web
          const s = pool[i % pool.length];
          const a = Math.random() * Math.PI * 2;
          const r = s.r * Math.sqrt(Math.random()) * 1.6;
          x = (s.x + Math.cos(a) * r + w) % w;
          y = (s.y + Math.sin(a) * r + h) % h;
        }
        data[i * 4] = x;
        data[i * 4 + 1] = y;
        data[i * 4 + 2] = Math.random() * Math.PI * 2;
        data[i * 4 + 3] = Math.random();
      }
      const G = TB.GL;
      const af = { internal: gl.RGBA32F, format: gl.RGBA, type: gl.FLOAT, filter: gl.NEAREST };
      this.agents = [G.createTarget(gl, this.aw, this.ah, Object.assign({ data: data }, af)), G.createTarget(gl, this.aw, this.ah, af)];
      const tf = { internal: gl.RGBA16F, format: gl.RGBA, type: gl.HALF_FLOAT, filter: gl.LINEAR, wrap: gl.REPEAT };
      this.trail = [G.createTarget(gl, w, h, tf), G.createTarget(gl, w, h, tf)];
      if (this.agents.indexOf(null) >= 0 || this.trail.indexOf(null) >= 0) {
        this.ok = false;
        this.dispose();
        return;
      }
      for (const t of this.trail) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb);
        gl.clearColor(0, 0, 0, 1);
        gl.clear(gl.COLOR_BUFFER_BIT);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      this.running = true;
    }

    step(time, params, decay, food, deposit) {
      if (!this.running) return;
      const gl = this.gl, res = [this.w, this.h];
      gl.bindVertexArray(this.vao);
      gl.disable(gl.BLEND);

      gl.bindFramebuffer(gl.FRAMEBUFFER, this.agents[1].fb);
      gl.viewport(0, 0, this.aw, this.ah);
      this.pUpdate.use().set({ uAgents: this.agents[0].tex, uTrail: this.trail[0].tex, uSimRes: res, uTime: time, uParams: params });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      this.agents.reverse();

      gl.bindFramebuffer(gl.FRAMEBUFFER, this.trail[0].fb);
      gl.viewport(0, 0, this.w, this.h);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      this.pDeposit.use().set({ uAgents: this.agents[0].tex, uSimRes: res, uAW: this.aw, uDeposit: deposit });
      gl.drawArrays(gl.POINTS, 0, this.aw * this.ah);
      gl.disable(gl.BLEND);

      gl.bindFramebuffer(gl.FRAMEBUFFER, this.trail[1].fb);
      this.pDiffuse.use().set({ uTrail: this.trail[0].tex, uSimRes: res, uDecay: decay, uFood: food });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      this.trail.reverse();
    }

    get texture() {
      return this.trail ? this.trail[0].tex : null;
    }

    dispose() {
      const G = TB.GL, gl = this.gl;
      (this.agents || []).forEach((t) => G.destroyTarget(gl, t));
      (this.trail || []).forEach((t) => G.destroyTarget(gl, t));
      this.agents = this.trail = null;
      this.running = false;
    }
  }

  TB.Physarum = Physarum;
})();
