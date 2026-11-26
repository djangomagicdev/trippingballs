/* Les murs respirent — generative soundscape (Web Audio).
 * Layers: sub drone · breathing noise (its LFO also drives the breathing walls) · binaural beat ·
 * slowly changing pad chords · FM bells (density follows the trip) · a wall clock that ticks,
 * stretches and stutters · gongs on each new movement · clicks are playable notes.
 */
(function () {
  'use strict';
  const TB = (window.TB = window.TB || {});
  const AC = window.AudioContext || window.webkitAudioContext;

  const FLAVORS = [
    { // Psilocybe — D, dorian / aeolian colours, woody bells
      root: 73.42,
      scale: [0, 3, 5, 7, 10, 12, 14, 15],
      chords: [[12, 19, 22, 26, 29], [8, 15, 19, 22, 26], [5, 12, 17, 21, 24], [10, 17, 22, 26, 29]],
      ratio: 3.5,
      carrier: 136,
    },
    { // LSD-25 — E lydian, glassy bells
      root: 82.41,
      scale: [0, 2, 4, 6, 7, 9, 11, 12],
      chords: [[12, 19, 23, 26, 30], [14, 21, 26, 30, 33], [9, 16, 21, 24, 28], [7, 14, 19, 23, 26]],
      ratio: 2.76,
      carrier: 164,
    },
  ];
  const DRONE = [
    { m: 0.5, type: 'sine', g: 0.30, det: 0 },
    { m: 1, type: 'sawtooth', g: 0.07, det: -8 },
    { m: 1, type: 'sawtooth', g: 0.07, det: 7 },
    { m: 1.5, type: 'triangle', g: 0.09, det: 3 },
    { m: 2, type: 'sine', g: 0.08, det: -3 },
  ];
  const MASTER = 0.85;
  const BREATH_HZ = 0.12;

  let ctx = null, N = null, flavor = 0, muted = false, started = false;
  let nextChord = 0, chordIdx = 0, nextTick = 0, tickFlip = false, breathT0 = 0, lastParams = 0;
  let freq = null;
  const bands = [0, 0, 0, 0];

  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const lerp = (a, b, t) => a + (b - a) * t;

  function panner(v) {
    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = v;
      return p;
    }
    return ctx.createGain();
  }

  function pinkNoise(seconds) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856;
        b4 = 0.55 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
        b6 = w * 0.115926;
      }
    }
    return buf;
  }

  function impulse(seconds, decay) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) {
        const x = i / len;
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - x, decay) * Math.min(1, i / 120);
      }
    }
    return buf;
  }

  function build() {
    const F = FLAVORS[flavor];
    const t = ctx.currentTime;
    const n = {};

    n.master = ctx.createGain();
    n.master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 14;
    comp.ratio.value = 3.5;
    comp.attack.value = 0.02;
    comp.release.value = 0.4;
    n.analyser = ctx.createAnalyser();
    n.analyser.fftSize = 1024;
    n.analyser.smoothingTimeConstant = 0.82;
    n.master.connect(comp);
    comp.connect(n.analyser);
    n.analyser.connect(ctx.destination);
    freq = new Uint8Array(n.analyser.frequencyBinCount);

    // reverb
    const reverb = ctx.createConvolver();
    reverb.buffer = impulse(5.5, 2.6);
    n.revIn = ctx.createGain();
    n.revOut = ctx.createGain();
    n.revOut.gain.value = 0.7;
    n.revIn.connect(reverb);
    reverb.connect(n.revOut);
    n.revOut.connect(n.master);

    // stereo ping-pong delay
    n.delayIn = ctx.createGain();
    const dl = ctx.createDelay(3), dr = ctx.createDelay(3);
    dl.delayTime.value = 0.43;
    dr.delayTime.value = 0.65;
    const fbl = ctx.createGain(), fbr = ctx.createGain();
    fbl.gain.value = 0.5;
    fbr.gain.value = 0.5;
    const dlp = ctx.createBiquadFilter();
    dlp.type = 'lowpass';
    dlp.frequency.value = 2800;
    const merge = ctx.createChannelMerger(2);
    n.delayIn.connect(dlp);
    dlp.connect(dl);
    dl.connect(fbl);
    fbl.connect(dr);
    dr.connect(fbr);
    fbr.connect(dl);
    dl.connect(merge, 0, 0);
    dr.connect(merge, 0, 1);
    const delayOut = ctx.createGain();
    delayOut.gain.value = 0.45;
    merge.connect(delayOut);
    delayOut.connect(n.master);
    delayOut.connect(n.revIn);

    // drone
    n.droneLP = ctx.createBiquadFilter();
    n.droneLP.type = 'lowpass';
    n.droneLP.frequency.value = 220;
    n.droneLP.Q.value = 0.9;
    n.droneBus = ctx.createGain();
    n.droneBus.gain.value = 0;
    const droneSend = ctx.createGain();
    droneSend.gain.value = 0.35;
    n.droneLP.connect(n.droneBus);
    n.droneBus.connect(n.master);
    n.droneBus.connect(droneSend);
    droneSend.connect(n.revIn);
    n.drone = DRONE.map((v) => {
      const o = ctx.createOscillator();
      o.type = v.type;
      o.frequency.value = F.root * v.m;
      o.detune.value = v.det;
      const g = ctx.createGain();
      g.gain.value = v.g;
      const l = ctx.createOscillator();
      l.frequency.value = 0.02 + Math.random() * 0.06;
      const lg = ctx.createGain();
      lg.gain.value = 5 + Math.random() * 5;
      l.connect(lg);
      lg.connect(o.detune);
      o.connect(g);
      g.connect(n.droneLP);
      o.start(t);
      l.start(t);
      return { o: o, m: v.m };
    });
    const fl = ctx.createOscillator();
    fl.frequency.value = 0.043;
    const flg = ctx.createGain();
    flg.gain.value = 90;
    fl.connect(flg);
    flg.connect(n.droneLP.frequency);
    fl.start(t);

    // breathing noise — the same LFO phase drives the walls (see breath())
    n.noise = pinkNoise(6);
    const ns = ctx.createBufferSource();
    ns.buffer = n.noise;
    ns.loop = true;
    const bbp = ctx.createBiquadFilter();
    bbp.type = 'bandpass';
    bbp.frequency.value = 650;
    bbp.Q.value = 0.8;
    const bgain = ctx.createGain();
    bgain.gain.value = 0.5;
    const blfo = ctx.createOscillator();
    blfo.frequency.value = BREATH_HZ;
    const blg = ctx.createGain();
    blg.gain.value = 0.5;
    const blf = ctx.createGain();
    blf.gain.value = 260;
    blfo.connect(blg);
    blg.connect(bgain.gain);
    blfo.connect(blf);
    blf.connect(bbp.frequency);
    n.breathAmt = ctx.createGain();
    n.breathAmt.gain.value = 0;
    ns.connect(bbp);
    bbp.connect(bgain);
    bgain.connect(n.breathAmt);
    n.breathAmt.connect(n.master);
    n.breathAmt.connect(n.revIn);
    ns.start(t);
    blfo.start(t);
    breathT0 = t;

    // binaural beat (headphones)
    n.oL = ctx.createOscillator();
    n.oR = ctx.createOscillator();
    n.oL.frequency.value = F.carrier;
    n.oR.frequency.value = F.carrier + 6;
    const bm = ctx.createChannelMerger(2);
    n.oL.connect(bm, 0, 0);
    n.oR.connect(bm, 0, 1);
    n.binGain = ctx.createGain();
    n.binGain.gain.value = 0;
    bm.connect(n.binGain);
    n.binGain.connect(n.master);
    n.oL.start(t);
    n.oR.start(t);

    // pads
    n.padLP = ctx.createBiquadFilter();
    n.padLP.type = 'lowpass';
    n.padLP.frequency.value = 700;
    n.padLP.Q.value = 0.4;
    n.padBus = ctx.createGain();
    n.padBus.gain.value = 0;
    const padSend = ctx.createGain();
    padSend.gain.value = 0.9;
    n.padLP.connect(n.padBus);
    n.padBus.connect(n.master);
    n.padBus.connect(padSend);
    padSend.connect(n.revIn);

    // bells
    n.bellBus = ctx.createGain();
    n.bellBus.gain.value = 0.55;
    const bellDelay = ctx.createGain();
    bellDelay.gain.value = 0.5;
    const bellRev = ctx.createGain();
    bellRev.gain.value = 0.7;
    n.bellBus.connect(n.master);
    n.bellBus.connect(bellDelay);
    bellDelay.connect(n.delayIn);
    n.bellBus.connect(bellRev);
    bellRev.connect(n.revIn);

    // clock ticks
    n.tickBus = ctx.createGain();
    n.tickBus.gain.value = 0;
    const tickRev = ctx.createGain();
    tickRev.gain.value = 0.25;
    n.tickBus.connect(n.master);
    n.tickBus.connect(tickRev);
    tickRev.connect(n.revIn);

    N = n;
    nextChord = t + 3;
    nextTick = t + 0.6;
    n.master.gain.setTargetAtTime(muted ? 0 : MASTER, t, 1.2);
  }

  function chord(when, dur) {
    const F = FLAVORS[flavor];
    const notes = F.chords[chordIdx % F.chords.length];
    chordIdx++;
    notes.forEach((semi, i) => {
      const f = F.root * Math.pow(2, semi / 12);
      for (let j = 0; j < 2; j++) {
        const o = ctx.createOscillator();
        o.type = j ? 'triangle' : 'sine';
        o.frequency.value = f;
        o.detune.value = (j ? 1 : -1) * (3 + Math.random() * 6);
        const g = ctx.createGain();
        const peak = (j ? 0.018 : 0.04) / (1 + i * 0.18);
        g.gain.setValueAtTime(0, when);
        g.gain.linearRampToValueAtTime(peak, when + dur * 0.4);
        g.gain.setValueAtTime(peak, when + dur * 0.62);
        g.gain.linearRampToValueAtTime(0, when + dur * 1.2);
        const p = panner((i / (notes.length - 1) - 0.5) * 0.9);
        o.connect(g);
        g.connect(p);
        p.connect(N.padLP);
        o.start(when);
        o.stop(when + dur * 1.25);
      }
    });
  }

  function bell(f, when, vel, pan, decay, ratio, amp) {
    amp = amp || 0.1;
    const car = ctx.createOscillator(), mod = ctx.createOscillator();
    car.frequency.value = f;
    mod.frequency.value = f * ratio;
    const mg = ctx.createGain();
    mg.gain.setValueAtTime(f * 1.8 * vel, when);
    mg.gain.exponentialRampToValueAtTime(Math.max(1, f * 0.02), when + decay * 0.5);
    mod.connect(mg);
    mg.connect(car.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(amp * vel, when + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, when + decay);
    const p = panner(pan);
    car.connect(g);
    g.connect(p);
    p.connect(N.bellBus);
    car.start(when);
    mod.start(when);
    car.stop(when + decay + 0.05);
    mod.stop(when + decay + 0.05);
  }

  function tick(when, tock) {
    const src = ctx.createBufferSource();
    src.buffer = N.noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = tock ? 1900 : 2600;
    bp.Q.value = 5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(1.6, when + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 0.055);
    src.connect(bp);
    bp.connect(g);
    g.connect(N.tickBus);
    src.start(when, Math.random() * 4, 0.08);
  }

  const Audio = {
    get started() { return started; },
    get muted() { return muted; },

    start(f) {
      if (!AC) return;
      if (ctx) {
        this.setFlavor(f);
        if (ctx.state === 'suspended') ctx.resume();
        return;
      }
      try {
        ctx = new AC({ latencyHint: 'playback' });
      } catch (e) {
        try { ctx = new AC(); } catch (e2) { return; }
      }
      flavor = f;
      build();
      started = true;
      if (ctx.state === 'suspended') ctx.resume();
    },

    setFlavor(f) {
      flavor = f;
      if (!ctx || !N) return;
      const F = FLAVORS[f], T = ctx.currentTime;
      N.drone.forEach((d) => d.o.frequency.setTargetAtTime(F.root * d.m, T, 1.5));
      N.oL.frequency.setTargetAtTime(F.carrier, T, 1.5);
      nextChord = T + 1;
    },

    toggleMute() {
      muted = !muted;
      if (ctx && N) {
        N.master.gain.setTargetAtTime(muted ? 0 : MASTER, ctx.currentTime, 0.25);
        if (!muted && ctx.state === 'suspended') ctx.resume();
      }
      return muted;
    },

    setHidden(hidden) {
      if (!ctx) return;
      if (hidden) ctx.suspend();
      else ctx.resume();
    },

    /* Breath phase shared by the walls and the noise LFO: sin(2π·0.12·t). */
    breath(fallbackTime) {
      if (ctx && started && ctx.state === 'running') return Math.sin(2 * Math.PI * BREATH_HZ * (ctx.currentTime - breathT0));
      return Math.sin(2 * Math.PI * BREATH_HZ * fallbackTime);
    },

    bands() {
      if (!ctx || !started || ctx.state !== 'running') {
        for (let i = 0; i < 4; i++) bands[i] *= 0.95;
        return bands;
      }
      N.analyser.getByteFrequencyData(freq);
      const bw = ctx.sampleRate / N.analyser.fftSize;
      const avg = (f0, f1) => {
        let s = 0, c = 0;
        for (let i = Math.max(1, Math.floor(f0 / bw)); i <= Math.min(freq.length - 1, Math.floor(f1 / bw)); i++) { s += freq[i]; c++; }
        return c ? s / c / 255 : 0;
      };
      // byte spectra are in dB: re-centre each band so the visuals pulse instead of shifting
      const raw = [avg(30, 200), avg(200, 2000), avg(2000, 8000)];
      const lo = [0.62, 0.25, 0.04], span = [0.36, 0.45, 0.4];
      for (let i = 0; i < 3; i++) bands[i] += (clamp((raw[i] - lo[i]) / span[i], 0, 1) - bands[i]) * 0.15;
      bands[3] = (bands[0] + bands[1] + bands[2]) / 3;
      return bands;
    },

    /* Output level (after the compressor) — used by the test harness. */
    level() {
      if (!N) return null;
      const buf = new Float32Array(N.analyser.fftSize);
      N.analyser.getFloatTimeDomainData(buf);
      let pk = 0, s = 0;
      for (let i = 0; i < buf.length; i++) { const x = buf[i]; if (Math.abs(x) > pk) pk = Math.abs(x); s += x * x; }
      return { peak: pk, rms: Math.sqrt(s / buf.length) };
    },

    update(t, chapter, dt) {
      if (!ctx || !started || !N) return;
      const A = TB.STORY.audio, kf = TB.kf, T = ctx.currentTime;
      if (T - lastParams > 0.1) {
        lastParams = T;
        N.droneBus.gain.setTargetAtTime(kf(A.drone, t), T, 0.8);
        N.droneLP.frequency.setTargetAtTime(kf(A.droneCut, t), T, 0.8);
        N.breathAmt.gain.setTargetAtTime(kf(A.breath, t), T, 0.8);
        N.padBus.gain.setTargetAtTime(kf(A.pad, t), T, 1.2);
        N.padLP.frequency.setTargetAtTime(kf(A.padCut, t), T, 1.0);
        N.binGain.gain.setTargetAtTime(kf(A.binaural, t), T, 1.0);
        N.oR.frequency.setTargetAtTime(FLAVORS[flavor].carrier + kf(A.beat, t), T, 1.5);
        N.tickBus.gain.setTargetAtTime(kf(A.tick, t), T, 0.4);
        N.revOut.gain.setTargetAtTime(kf(A.reverb, t) * 0.8, T, 1.0);
      }
      if (T + 0.3 > nextChord && kf(A.pad, t) > 0.01) {
        const dur = kf(A.chordDur, t);
        chord(Math.max(nextChord, T + 0.05), dur);
        nextChord = Math.max(nextChord, T) + dur * 0.72;
      }
      const rate = kf(A.bells, t);
      if (Math.random() < rate * dt) {
        const F = FLAVORS[flavor];
        const deg = F.scale[(Math.random() * F.scale.length) | 0];
        const oct = 3 + ((Math.random() * 2) | 0);
        bell(F.root * Math.pow(2, oct + deg / 12), T + 0.02, 0.35 + Math.random() * 0.4, Math.random() * 1.6 - 0.8, 2.5 + Math.random() * 2.5, F.ratio);
      }
      if (kf(A.tick, t) > 0.005 && T + 0.2 > nextTick) {
        const interval = chapter === 4 ? 0.3 + Math.random() * 2.0 : lerp(1.0, 1.75, clamp(t - 0.7, 0, 1));
        tick(Math.max(nextTick, T + 0.01), tickFlip);
        tickFlip = !tickFlip;
        nextTick = Math.max(nextTick, T) + interval;
      }
    },

    chapter(c) {
      if (!ctx || !started || !N) return;
      const F = FLAVORS[flavor];
      bell(F.root * 2, ctx.currentTime + 0.05, c === 6 ? 0.9 : 0.6, 0, 7, 1.41, 0.16);
    },

    pluck(x, y) {
      if (!ctx || !started || !N) return;
      const F = FLAVORS[flavor];
      const idx = Math.floor(clamp(x, 0, 0.999) * F.scale.length);
      const oct = 2 + Math.floor(clamp(y, 0, 0.999) * 3);
      bell(F.root * Math.pow(2, oct + F.scale[idx] / 12), ctx.currentTime + 0.005, 0.8, (x - 0.5) * 1.4, 3.5, F.ratio, 0.18);
    },
  };

  TB.Audio = Audio;
})();
