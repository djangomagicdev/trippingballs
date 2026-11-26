/* Les murs respirent — orchestration: timeline, rendering pipeline, voices, input. */
(function () {
  'use strict';

  const TB = window.TB;
  const STORY = TB.STORY;
  const CH = STORY.chapters;
  const N = CH.length;
  const KF = STORY.kf;
  const kf = TB.kf;
  const TRANS = 0.72; // chapter progress at which the next scene starts bleeding in

  const qs = new URLSearchParams(location.search);
  const DEBUG = qs.has('debug');
  const FREEZE = qs.has('freeze');
  const REDUCED = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const COARSE = window.matchMedia && matchMedia('(pointer: coarse)').matches;
  const UA = navigator.userAgent;
  const SAFARI = /safari/i.test(UA) && !/chrome|chromium|crios|fxios|android|edg/i.test(UA);
  const root = document.documentElement;
  if (SAFARI) root.classList.add('no-melt');

  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const lerp = (a, b, t) => a + (b - a) * t;
  const sstep = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
  const pick = (v, door) => (typeof v === 'string' || Array.isArray(v) ? v : door ? v.l : v.p);

  const $ = (s) => document.querySelector(s);
  const canvas = $('#gl'), intro = $('#intro'), voiceEl = $('#voice'), clockEl = $('#clock'), doorLabel = $('#door-label'),
    chapterEl = $('#chapter'), logEl = $('#log'), logTxt = $('#log .txt'), timeline = $('#timeline'), marker = $('#marker'),
    endEl = $('#end'), hintEl = $('#hint'), cursorEl = $('#cursor'), btnSound = $('#btn-sound'), btnFs = $('#btn-fs'),
    meltDisp = $('#melt-disp'), meltTurb = $('#melt-turb'), errEl = $('#err');

  function report(msg) {
    console.error(msg);
    if (DEBUG && errEl) { errEl.hidden = false; errEl.textContent += msg + '\n\n'; }
  }
  window.addEventListener('error', (e) => report(String(e.message)));

  function noGL() {
    const n = $('.nogl');
    if (n) n.hidden = false;
    document.querySelectorAll('.door').forEach((d) => { d.disabled = true; });
  }

  /* ───────────────────────── WebGL setup ───────────────────────── */

  const gl = canvas.getContext('webgl2', {
    antialias: false, alpha: false, depth: false, stencil: false,
    premultipliedAlpha: false, powerPreference: 'high-performance',
  });
  if (!gl) { noGL(); return; }

  const SH = TB.SH;
  const vao = gl.createVertexArray();
  const progs = {};
  const sceneStart = {};
  CH.forEach((c, i) => { if (!(c.scene in sceneStart)) sceneStart[c.scene] = i; });
  const phys = new TB.Physarum(gl, COARSE ? { aw: 256, ah: 256 } : { aw: 512, ah: 256 });
  const queue = ['walls', 'mandala', 'tunnel', 'fractal', 'light', 'mycelium', 'dawn', 'physarum'];

  function compile(name) {
    if (name === 'physarum') { phys.compile(); return; }
    try {
      const src = name === 'composite' ? SH.composite : name === 'present' ? SH.present : SH.scene(name);
      progs[name] = new TB.GL.Program(gl, SH.VS, src, name);
    } catch (err) {
      progs[name] = null;
      report(err.message || String(err));
    }
  }
  const finishCompile = () => { while (queue.length) compile(queue.shift()); };

  ['composite', 'present', 'marble'].forEach(compile);
  if (!progs.composite || !progs.present) { noGL(); return; }

  const dummy = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, dummy);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));

  /* ───────────────────────── state ───────────────────────── */

  const S = {
    phase: 'intro',            // intro → leaving → trip
    flavor: 0, flavorView: 0.5, flavorTarget: 0.5, hover: -1,
    t: 0, target: 0, chapter: -1, paused: false,
    time: 0, last: performance.now(), timeScale: REDUCED ? 0.55 : 1,
    motion: REDUCED ? 0.45 : 1,
    exposure: 0, exposureTarget: 0.42,
    quality: COARSE ? 0.55 : 0.8, qMax: COARSE ? 0.8 : 1, ema: 16.7, lastQ: 0, tripStart: 0,
    mouse: [0.5, 0.5], mouseS: [0.5, 0.5], cursorOn: 0,
    ripples: [], food: 0, burst: 0,
    idle: 0, idleOn: false,
    vc: -1, logs: [], logStr: null, logFade: false, clockStr: '', clockAcc: 1, glitchAcc: 0,
    endShown: false, cssAmp: '', meltAcc: 1, hintTimer: 0,
    mycLast: -10, phaseWalls: 0, drag: null,
  };

  /* ───────────────────────── render targets ───────────────────────── */

  let rw = 0, rh = 0, cw = 0, chh = 0, tA = null, tB = null, fbi = 0;
  const fbs = [null, null];

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = Math.max(1, window.innerWidth), H = Math.max(1, window.innerHeight);
    cw = Math.round(W * dpr);
    chh = Math.round(H * dpr);
    if (canvas.width !== cw || canvas.height !== chh) { canvas.width = cw; canvas.height = chh; }
    const base = Math.min(window.devicePixelRatio || 1, 1.5);
    const nw = Math.max(32, Math.round(W * base * S.quality));
    const nh = Math.max(32, Math.round(H * base * S.quality));
    if (nw === rw && nh === rh && tA) return;
    rw = nw;
    rh = nh;
    [tA, tB, fbs[0], fbs[1]].forEach((t) => TB.GL.destroyTarget(gl, t));
    tA = TB.GL.createTarget(gl, rw, rh);
    tB = TB.GL.createTarget(gl, rw, rh);
    fbs[0] = TB.GL.createTarget(gl, rw, rh, { mipmap: true });
    fbs[1] = TB.GL.createTarget(gl, rw, rh, { mipmap: true });
    for (const t of fbs) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bindTexture(gl.TEXTURE_2D, t.tex);
      gl.generateMipmap(gl.TEXTURE_2D);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /* ───────────────────────── the voices ───────────────────────── */

  let blocks = [];
  function buildVoice(door) {
    voiceEl.textContent = '';
    S.logs = CH.map((c) => pick(c.log, door));
    blocks = CH.map((c) => {
      const el = document.createElement('div');
      el.className = 'vblock pos-' + (c.pos || 'c') + (c.dissolve ? ' dissolve' : '');
      const lines = pick(c.voice, door).map((txt) => {
        const line = document.createElement('p');
        line.className = 'line';
        const sr = document.createElement('span');
        sr.className = 'sr';
        sr.textContent = txt;
        line.appendChild(sr);
        const melt = document.createElement('span');
        melt.className = 'melt';
        melt.setAttribute('aria-hidden', 'true');
        let idx = 0;
        const words = txt.split(' ');
        words.forEach((word, wi) => {
          const w = document.createElement('span');
          w.className = 'w';
          for (const chr of word) {
            const s = document.createElement('span');
            s.className = 'ch';
            s.textContent = chr;
            s.style.setProperty('--i', idx++);
            s.style.setProperty('--r1', (Math.random() * 2 - 1).toFixed(3));
            s.style.setProperty('--r2', (Math.random() * 2 - 1).toFixed(3));
            w.appendChild(s);
          }
          melt.appendChild(w);
          if (wi < words.length - 1) melt.appendChild(document.createTextNode(' '));
          idx++;
        });
        line.appendChild(melt);
        el.appendChild(line);
        return line;
      });
      voiceEl.appendChild(el);
      return { el: el, lines: lines, state: lines.map(() => 0) };
    });
    S.vc = -1;
    S.logStr = null;
  }

  function updateVoice(c, p) {
    if (c !== S.vc) {
      if (S.vc >= 0 && blocks[S.vc]) {
        const b = blocks[S.vc];
        b.lines.forEach((l, j) => { if (b.state[j] === 1) { l.classList.remove('on'); l.classList.add('off'); b.state[j] = 2; } });
      }
      S.vc = c;
    }
    const b = blocks[c];
    if (!b) return;
    const hideAt = CH[c].hideAt || 0.84;
    for (let j = 0; j < b.lines.length; j++) {
      const at = 0.06 + j * 0.17;
      const st = p < at ? 0 : p < hideAt ? 1 : 2;
      if (b.state[j] !== st) {
        b.state[j] = st;
        b.lines[j].classList.toggle('on', st === 1);
        b.lines[j].classList.toggle('off', st === 2);
      }
    }
  }

  const GLYPHS = '▒░▓█▚▞∴∵·';
  function updateLog(c, p, dt) {
    const base = S.logs[c] || '';
    let out;
    if (CH[c].glitchLog) {
      S.glitchAcc += dt;
      if (S.glitchAcc < 0.1 && S.logStr !== null) return;
      S.glitchAcc = 0;
      const len = Math.floor(sstep(0.02, 0.6, p) * 72);
      let g = '';
      for (let i = 0; i < len; i++) g += Math.random() < 0.16 ? ' ' : GLYPHS[(Math.random() * GLYPHS.length) | 0];
      out = base + g + (p > 0.55 ? ' [illisible]' : '');
    } else {
      out = base.slice(0, Math.floor(clamp((p - 0.015) / 0.32, 0, 1) * base.length));
    }
    if (out !== S.logStr) { logTxt.textContent = out; S.logStr = out; }
    const fade = p > 0.93;
    if (fade !== S.logFade) { logEl.classList.toggle('fade', fade); S.logFade = fade; }
  }

  const pad2 = (n) => (n < 10 ? '0' : '') + n;
  function clockStr(c, p) {
    const ch = CH[c];
    if (ch.clock === 'inf') return 'T+∞';
    const m = lerp(ch.clock[0], ch.clock[1], p);
    let s = 'T+' + pad2(Math.floor(m / 60)) + ':' + pad2(Math.floor(m % 60));
    if (ch.glitch) s = s.replace(/\d/g, (d) => (Math.random() < 0.22 ? (Math.random() < 0.5 ? '?' : String((Math.random() * 10) | 0)) : d));
    return s;
  }

  /* ───────────────────────── timeline UI ───────────────────────── */

  const ticks = CH.map((c, i) => {
    const b = document.createElement('button');
    b.className = 'tick';
    b.type = 'button';
    b.style.top = (i / N) * 100 + '%';
    b.setAttribute('aria-label', 'Mouvement ' + STORY.roman[i] + ' — ' + c.title);
    const lbl = document.createElement('span');
    lbl.className = 'lbl';
    lbl.textContent = STORY.roman[i] + ' · ' + c.title;
    b.appendChild(lbl);
    b.addEventListener('click', (e) => { e.stopPropagation(); goto(i); });
    timeline.appendChild(b);
    return b;
  });

  function goto(i) {
    if (S.phase !== 'trip' || S.paused) return;
    S.target = clamp(i, 0, N - 0.001);
    S.idle = 0;
    hideHint();
  }

  function onChapter(c, prev) {
    const ch = CH[c];
    chapterEl.innerHTML = '';
    const num = document.createElement('span');
    num.className = 'num';
    num.textContent = STORY.roman[c];
    const ttl = document.createElement('span');
    ttl.className = 'ttl';
    ttl.textContent = ch.title;
    chapterEl.append(num, ttl);
    chapterEl.classList.remove('flash');
    void chapterEl.offsetWidth;
    chapterEl.classList.add('flash');
    ticks.forEach((tk, i) => tk.classList.toggle('current', i === c));
    document.body.dataset.ch = ch.id;
    if (prev !== -1) TB.Audio.chapter(c);
    S.logStr = null;
  }

  function showHint() {
    const txt = hintEl.querySelector('.hint-txt');
    txt.textContent = COARSE
      ? 'glisse pour voyager dans le temps · touche pour faire des vagues'
      : 'défile pour voyager dans le temps · clique pour faire des vagues';
    hintEl.classList.add('show');
    clearTimeout(S.hintTimer);
    S.hintTimer = setTimeout(hideHint, 9000);
  }
  function hideHint() { hintEl.classList.remove('show'); }

  /* ───────────────────────── flow ───────────────────────── */

  function setDoor(door) {
    S.flavor = door;
    S.flavorTarget = door;
    doorLabel.textContent = door ? 'LSD-25' : 'Psilocybe';
    buildVoice(door);
  }

  function choose(door, btn) {
    if (S.phase !== 'intro') return;
    S.phase = 'leaving';
    S.hover = door;
    finishCompile();
    setDoor(door);
    TB.Audio.start(door);
    syncSoundButton();
    if (btn) btn.setAttribute('data-chosen', '');
    intro.classList.add('leaving');
    S.exposureTarget = 0;
    setTimeout(() => beginTrip(0), 1700);
  }

  function beginTrip(t0) {
    S.phase = 'trip';
    S.t = S.target = t0;
    S.chapter = -1;
    intro.hidden = true;
    document.body.classList.add('trip');
    S.exposureTarget = 1;
    S.tripStart = performance.now();
    showHint();
  }

  function restart(door) {
    if (S.phase !== 'trip' || S.paused) return;
    S.paused = true;
    S.endShown = false;
    endEl.classList.remove('show');
    endEl.setAttribute('aria-hidden', 'true');
    S.exposureTarget = 0;
    setTimeout(() => {
      if (door !== S.flavor) { setDoor(door); TB.Audio.setFlavor(door); }
      else blocks.forEach((b) => { b.lines.forEach((l) => l.classList.remove('on', 'off')); b.state.fill(0); });
      S.t = S.target = 0;
      S.chapter = -1;
      S.vc = -1;
      phys.running = false;
      S.paused = false;
      S.exposureTarget = 1;
      showHint();
    }, 1500);
  }

  function syncSoundButton() {
    const off = !TB.Audio.started || TB.Audio.muted;
    btnSound.classList.toggle('muted', off);
    btnSound.setAttribute('aria-label', off ? 'Activer le son' : 'Couper le son');
  }
  function toggleSound() {
    if (!TB.Audio.started) TB.Audio.start(S.flavor);
    else TB.Audio.toggleMute();
    syncSoundButton();
  }

  const fsSupported = !!(root.requestFullscreen || root.webkitRequestFullscreen);
  if (!fsSupported) btnFs.hidden = true;
  function toggleFullscreen() {
    if (!fsSupported) return;
    const d = document;
    try {
      const r = d.fullscreenElement || d.webkitFullscreenElement
        ? (d.exitFullscreen || d.webkitExitFullscreen).call(d)
        : (root.requestFullscreen || root.webkitRequestFullscreen).call(root);
      if (r && r.catch) r.catch(() => {});
    } catch (e) { /* ignore */ }
  }

  /* ───────────────────────── input ───────────────────────── */

  document.querySelectorAll('.door').forEach((btn) => {
    const door = +btn.dataset.door;
    btn.addEventListener('pointerenter', () => { if (S.phase === 'intro') S.hover = door; });
    btn.addEventListener('pointerleave', () => { if (S.phase === 'intro') S.hover = -1; });
    btn.addEventListener('focus', () => { if (S.phase === 'intro') S.hover = door; });
    btn.addEventListener('blur', () => { if (S.phase === 'intro') S.hover = -1; });
    btn.addEventListener('click', () => choose(door, btn));
  });

  window.addEventListener('pointermove', (e) => {
    S.mouse[0] = e.clientX / window.innerWidth;
    S.mouse[1] = 1 - e.clientY / window.innerHeight;
    S.idle = 0;
    S.food = 1;
    if (e.pointerType === 'mouse') {
      cursorEl.style.transform = 'translate3d(' + e.clientX + 'px,' + e.clientY + 'px,0)';
      const on = S.phase === 'trip' && e.target === canvas;
      cursorEl.classList.toggle('on', on);
      S.cursorOn = on ? 1 : 0;
    }
    if (S.drag && e.pointerId === S.drag.id && S.phase === 'trip' && !S.paused) {
      const dy = S.drag.y - e.clientY;
      S.drag.y = e.clientY;
      S.target = clamp(S.target + (dy / window.innerHeight) * 1.1, 0, N - 0.001);
      if (Math.abs(dy) > 2) hideHint();
    }
  }, { passive: true });

  canvas.addEventListener('pointerdown', (e) => {
    S.idle = 0;
    if (S.phase !== 'trip') return;
    const x = e.clientX / window.innerWidth, y = 1 - e.clientY / window.innerHeight;
    S.ripples.push({ x: x, y: y, t0: S.time, s: 1 });
    if (S.ripples.length > 8) S.ripples.shift();
    S.burst = 1;
    TB.Audio.pluck(x, y);
    cursorEl.classList.add('press');
    if (e.pointerType !== 'mouse') S.drag = { id: e.pointerId, y: e.clientY };
  });
  const endDrag = () => { S.drag = null; cursorEl.classList.remove('press'); };
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);
  document.addEventListener('pointerleave', () => { cursorEl.classList.remove('on'); S.cursorOn = 0; });

  window.addEventListener('wheel', (e) => {
    if (S.phase !== 'trip') return;
    e.preventDefault();
    if (S.paused) return;
    let dy = e.deltaY;
    if (e.deltaMode === 1) dy *= 32;
    else if (e.deltaMode === 2) dy *= window.innerHeight;
    S.target = clamp(S.target + dy / 1500, 0, N - 0.001);
    S.idle = 0;
    hideHint();
  }, { passive: false });

  window.addEventListener('keydown', (e) => {
    const k = e.key;
    const onButton = e.target && e.target.tagName === 'BUTTON';
    S.idle = 0;
    if (S.phase === 'trip') {
      if (k === 'ArrowDown' || k === 'PageDown' || k === 'ArrowRight' || (k === ' ' && !onButton)) {
        e.preventDefault();
        goto(Math.floor(S.target + 0.0001) + 1);
      } else if (k === 'ArrowUp' || k === 'PageUp' || k === 'ArrowLeft') {
        e.preventDefault();
        goto(Math.floor(S.target - 0.06));
      } else if (k === 'Home') goto(0);
      else if (k === 'End') goto(N - 1);
      else if (k === 'h' || k === 'H') document.body.classList.toggle('nohud');
      else if (k === 'm' || k === 'M') toggleSound();
    }
    if (k === 'f' || k === 'F') toggleFullscreen();
  });

  btnSound.addEventListener('click', toggleSound);
  btnFs.addEventListener('click', toggleFullscreen);
  $('#btn-again').addEventListener('click', () => restart(S.flavor));
  $('#btn-other').addEventListener('click', () => restart(1 - S.flavor));

  let resizeTimer = 0;
  window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(resize, 120); });
  document.addEventListener('visibilitychange', () => TB.Audio.setHidden(document.hidden));

  let raf = 0;
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    cancelAnimationFrame(raf);
    $('#lost').hidden = false;
  });

  /* ───────────────────────── per-frame ───────────────────────── */

  const rip = new Float32Array(32);

  function step(dt) {
    if (S.phase === 'trip') {
      if (!FREEZE && !S.paused) {
        const c = clamp(Math.floor(S.target), 0, N - 1);
        S.target = Math.min(S.target + dt / CH[c].dur, N - 0.001);
      }
      S.t = FREEZE ? S.target : S.t + (S.target - S.t) * (1 - Math.exp(-dt * 2.2));
      const c = clamp(Math.floor(S.t), 0, N - 1);
      if (c !== S.chapter) { onChapter(c, S.chapter); S.chapter = c; }
      TB.Audio.update(S.t, c, dt);
      const wp = S.t - sceneStart.walls;
      S.phaseWalls += dt * S.timeScale * 0.3 * sstep(0.5, 1.3, wp);
    } else if (S.phase === 'intro') {
      S.flavorTarget = S.hover >= 0 ? S.hover : 0.5 + 0.5 * Math.sin(S.time * 0.21);
    }
    S.flavorView += (S.flavorTarget - S.flavorView) * (1 - Math.exp(-dt * 2.5));
    S.exposure += (S.exposureTarget - S.exposure) * (1 - Math.exp(-dt * 1.6));
    const km = 1 - Math.exp(-dt * 3);
    S.mouseS[0] += (S.mouse[0] - S.mouseS[0]) * km;
    S.mouseS[1] += (S.mouse[1] - S.mouseS[1]) * km;
    for (let i = S.ripples.length - 1; i >= 0; i--) if (S.time - S.ripples[i].t0 > 4.5) S.ripples.splice(i, 1);
    S.burst = Math.max(0, S.burst - dt * 2);
    S.food = Math.max(0, S.food - dt * 1.5);
    S.idle += dt;
  }

  function simSize() {
    const w = COARSE ? 480 : 960;
    return [w, Math.max(64, Math.round((w * window.innerHeight) / Math.max(1, window.innerWidth)))];
  }

  function renderScene(name, target, common) {
    const prog = progs[name];
    const uP = S.phase === 'trip' ? S.t - sceneStart[name] : 0.35;
    let extra = null;
    if (name === 'mycelium') {
      S.mycLast = S.time;
      if (phys.ok) {
        if (!phys.running) phys.init(simSize());
      }
      if (phys.ok && phys.running) {
        const lp = clamp(uP, 0, 1);
        const food = [S.mouse[0] * phys.w, S.mouse[1] * phys.h, S.food * 0.8 + S.burst * 25, 6 + S.burst * 20];
        // sensor angle, turn angle (≈ 2× sensor → networks, not blobs), sensor distance (grows: the web coarsens), step
        phys.step(S.time, [0.4, 0.75 + 0.15 * lp, 7 + 7 * lp, 1.0], 0.9, food, 0.3);
        extra = { uTrail: phys.texture, uSim: 1 };
      } else {
        extra = { uTrail: dummy, uSim: 0 };
      }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.fb);
    gl.viewport(0, 0, rw, rh);
    gl.bindVertexArray(vao);
    gl.disable(gl.BLEND);
    if (!prog) {
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      return;
    }
    common.uP = uP;
    common.uPhase = name === 'walls' ? S.phaseWalls : 0;
    prog.use().set(common);
    if (extra) prog.set(extra);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function draw(dt) {
    const inTrip = S.phase === 'trip';
    const c = clamp(Math.floor(S.t), 0, N - 1), p = S.t - c;
    let sA = 'marble', sB = null, mix = 0;
    if (inTrip) {
      sA = CH[c].scene;
      if (c + 1 < N && CH[c + 1].scene !== sA) {
        mix = sstep(TRANS, 1, p);
        if (mix > 0) sB = CH[c + 1].scene;
      }
    }
    const I = inTrip ? kf(KF.intensity, S.t) : 0.3;
    const bands = TB.Audio.bands();
    const common = {
      uRes: [rw, rh], uTime: S.time, uI: I * S.motion, uMouse: S.mouseS, uFlavor: S.flavorView,
      uAudio: bands, uBreath: TB.Audio.breath(S.time), uP: 0, uPhase: 0,
    };
    if (mix < 1) renderScene(sA, tA, common);
    if (mix > 0) renderScene(sB, tB, common);
    if (phys.running && S.time - S.mycLast > 1.5) phys.running = false;

    const src = fbs[fbi], dst = fbs[1 - fbi];
    gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fb);
    gl.viewport(0, 0, rw, rh);
    gl.bindVertexArray(vao);
    rip.fill(0);
    let n = 0;
    for (const r of S.ripples) {
      if (n >= 8) break;
      rip[n * 4] = r.x;
      rip[n * 4 + 1] = r.y;
      rip[n * 4 + 2] = S.time - r.t0;
      rip[n * 4 + 3] = r.s * S.motion;
      n++;
    }
    progs.composite.use().set({
      uA: tA.tex, uB: tB.tex, uPrev: src.tex, uMix: mix,
      uRes: [rw, rh], uTime: S.time, uDt: Math.min(dt, 0.05) * S.timeScale, uI: I * S.motion,
      uFeedback: (inTrip ? kf(KF.feedback, S.t) : 0.25) * (REDUCED ? 0.5 : 1),
      uChroma: (inTrip ? kf(KF.chroma, S.t) : 0.2) * S.motion,
      uWarp: (inTrip ? kf(KF.warp, S.t) : 0.3) * S.motion,
      uFlavor: S.flavorView, uMouse: S.mouseS, uCursor: S.mouse, uCursorOn: S.cursorOn, uRip: rip, uAudio: bands,
    });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindTexture(gl.TEXTURE_2D, dst.tex);
    gl.generateMipmap(gl.TEXTURE_2D);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, cw, chh);
    progs.present.use().set({
      uTex: dst.tex, uRes: [cw, chh], uTime: S.time,
      uBloom: inTrip ? kf(KF.bloom, S.t) : 0.35,
      uSat: inTrip ? kf(KF.sat, S.t) : 0.8,
      uExposure: S.exposure, uGrain: 0.035,
    });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    fbi = 1 - fbi;
  }

  function dom(dt) {
    const idle = S.idle > 3.6 && S.phase === 'trip';
    if (idle !== S.idleOn) { document.body.classList.toggle('idle', idle); S.idleOn = idle; }
    if (S.phase !== 'trip') return;
    const c = clamp(Math.floor(S.t), 0, N - 1), p = S.t - c;
    updateVoice(c, p);
    updateLog(c, p, dt);
    S.clockAcc += dt;
    if (S.clockAcc > (CH[c].glitch ? 0.09 : 0.25)) {
      S.clockAcc = 0;
      const s = clockStr(c, p);
      if (s !== S.clockStr) { clockEl.textContent = s; S.clockStr = s; }
    }
    marker.style.top = ((S.t / N) * 100).toFixed(2) + '%';
    const showEnd = c === N - 1 && p > 0.56 && !S.paused;
    if (showEnd !== S.endShown) {
      S.endShown = showEnd;
      endEl.classList.toggle('show', showEnd);
      endEl.setAttribute('aria-hidden', showEnd ? 'false' : 'true');
    }
    const I = kf(KF.intensity, S.t) * S.motion;
    const amp = (0.012 + I * 0.07).toFixed(3);
    if (amp !== S.cssAmp) { root.style.setProperty('--amp', amp + 'em'); S.cssAmp = amp; }
    S.meltAcc += dt;
    if (S.meltAcc > 0.085 && meltDisp && !SAFARI) {
      S.meltAcc = 0;
      meltDisp.setAttribute('scale', (2 + I * 16).toFixed(1));
      meltTurb.setAttribute('baseFrequency',
        (0.006 + 0.003 * Math.sin(S.time * 0.23)).toFixed(4) + ' ' + (0.016 + 0.006 * Math.cos(S.time * 0.17)).toFixed(4));
    }
  }

  function adapt(now) {
    if (now - S.lastQ < 1500) return;
    S.lastQ = now;
    if (S.phase !== 'trip' || now - S.tripStart < 2500 || qs.has('q')) return;
    let q = S.quality;
    if (S.ema > 22 && q > 0.36) q = Math.max(0.36, q * 0.85);
    else if (S.ema < 12.5 && q < S.qMax) q = Math.min(S.qMax, q * 1.1);
    if (Math.abs(q - S.quality) > 0.01) { S.quality = q; resize(); }
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    let dt = (now - S.last) / 1000;
    S.last = now;
    if (!(dt > 0)) dt = 1 / 60;
    dt = Math.min(dt, 0.1);
    S.time += dt * S.timeScale;
    S.ema = lerp(S.ema, dt * 1000, 0.04);
    if (queue.length && S.phase === 'intro') compile(queue.shift());
    step(dt);
    draw(dt);
    dom(dt);
    adapt(now);
  }

  /* ───────────────────────── go ───────────────────────── */

  if (qs.has('q')) S.quality = clamp(parseFloat(qs.get('q')) || S.quality, 0.2, 1.5);
  resize();
  syncSoundButton();

  // Deep link (also used for testing): ?door=lsd&t=5.3[&freeze]
  const t0 = parseFloat(qs.get('t'));
  const doorParam = qs.get('door');
  if (!isNaN(t0) || doorParam) {
    finishCompile();
    setDoor(doorParam === 'lsd' || doorParam === '1' ? 1 : 0);
    intro.classList.add('leaving');
    S.flavorView = S.flavor;
    S.exposure = 1;
    beginTrip(isNaN(t0) ? 0 : clamp(t0, 0, N - 0.001));
  }
  if (qs.has('mx')) { S.mouse[0] = S.mouseS[0] = parseFloat(qs.get('mx')); S.mouse[1] = S.mouseS[1] = parseFloat(qs.get('my') || '0.5'); }

  TB.debug = { S: S, progs: progs, phys: phys };
  raf = requestAnimationFrame(frame);
})();
