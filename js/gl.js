/* Les murs respirent — tiny WebGL2 helpers (programs with reflected uniforms, render targets). */
(function () {
  'use strict';
  const TB = (window.TB = window.TB || {});

  function compile(gl, type, src, label) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost()) {
      const log = gl.getShaderInfoLog(sh) || '';
      gl.deleteShader(sh);
      const numbered = src.split('\n').map((l, i) => String(i + 1).padStart(4) + '  ' + l).join('\n');
      throw new Error('[' + label + '] compile error\n' + log + '\n' + numbered);
    }
    return sh;
  }

  class Program {
    constructor(gl, vsSrc, fsSrc, label) {
      this.gl = gl;
      this.label = label;
      const vs = compile(gl, gl.VERTEX_SHADER, vsSrc, label + ' (vs)');
      const fs = compile(gl, gl.FRAGMENT_SHADER, fsSrc, label + ' (fs)');
      const p = gl.createProgram();
      gl.attachShader(p, vs);
      gl.attachShader(p, fs);
      gl.linkProgram(p);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) {
        throw new Error('[' + label + '] link error\n' + gl.getProgramInfoLog(p));
      }
      this.prog = p;
      this.uniforms = {};
      const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      let unit = 0;
      for (let i = 0; i < n; i++) {
        const info = gl.getActiveUniform(p, i);
        const name = info.name.replace(/\[0\]$/, '');
        const u = { loc: gl.getUniformLocation(p, info.name), type: info.type, size: info.size };
        if (info.type === gl.SAMPLER_2D) u.unit = unit++;
        this.uniforms[name] = u;
      }
    }
    use() {
      this.gl.useProgram(this.prog);
      return this;
    }
    set(values) {
      const gl = this.gl;
      for (const k in values) {
        const u = this.uniforms[k];
        if (!u) continue;
        const v = values[k];
        switch (u.type) {
          case gl.FLOAT: u.size > 1 ? gl.uniform1fv(u.loc, v) : gl.uniform1f(u.loc, v); break;
          case gl.FLOAT_VEC2: gl.uniform2fv(u.loc, v); break;
          case gl.FLOAT_VEC3: gl.uniform3fv(u.loc, v); break;
          case gl.FLOAT_VEC4: gl.uniform4fv(u.loc, v); break;
          case gl.INT: case gl.BOOL: gl.uniform1i(u.loc, v); break;
          case gl.SAMPLER_2D:
            gl.activeTexture(gl.TEXTURE0 + u.unit);
            gl.bindTexture(gl.TEXTURE_2D, v);
            gl.uniform1i(u.loc, u.unit);
            break;
          default: break;
        }
      }
      return this;
    }
  }

  /* A texture + framebuffer pair. Returns null if the format is not renderable here. */
  function createTarget(gl, w, h, opt) {
    opt = opt || {};
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, opt.internal || gl.RGBA8, w, h, 0, opt.format || gl.RGBA, opt.type || gl.UNSIGNED_BYTE, opt.data || null);
    const filter = opt.filter || gl.LINEAR;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, opt.mipmap ? gl.LINEAR_MIPMAP_LINEAR : filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, opt.wrap || gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, opt.wrap || gl.CLAMP_TO_EDGE);
    if (opt.mipmap) gl.generateMipmap(gl.TEXTURE_2D);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (!ok) {
      gl.deleteFramebuffer(fb);
      gl.deleteTexture(tex);
      return null;
    }
    return { tex: tex, fb: fb, w: w, h: h };
  }

  function destroyTarget(gl, t) {
    if (!t) return;
    gl.deleteFramebuffer(t.fb);
    gl.deleteTexture(t.tex);
  }

  TB.GL = { Program: Program, createTarget: createTarget, destroyTarget: destroyTarget };
})();
