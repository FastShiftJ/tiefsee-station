// audio.js – Unterwasserklang, vollständig im Browser erzeugt
'use strict';
{
  const { clamp, lerp } = TS, S = TS.audio = { vol: .8, music: .7, on: false };
  let c, master, water, dry, rev, mus, noiseB, nodes = {}, tCrackle = 0, tNote = 3, tBreath = 1.5, inhale = true, chord = 0;
  const R = Math.random, rr = (a, b) => a + R() * (b - a);
  const gain = (v, to) => { const g = c.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  const filt = (t, f, q, to) => { const b = c.createBiquadFilter(); b.type = t; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };
  const loop = to => { const s = c.createBufferSource(); s.buffer = noiseB; s.loop = true; s.connect(to); s.start(0, R() * 3); return s; };
  S.start = () => {
    if (c) { if (c.state !== 'running') c.resume().catch(() => { }); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try { c = new AC(); } catch (e) { return; }
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; comp.connect(c.destination);
    master = gain(S.vol, comp); water = filt('lowpass', 2600, .3, master); dry = gain(.8, master);
    noiseB = c.createBuffer(1, c.sampleRate * 5, c.sampleRate); { const d = noiseB.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { b = (b + .025 * (R() * 2 - 1)) / 1.025; d[i] = b * 3.2 + (R() * 2 - 1) * .12; } }
    const ir = c.createBuffer(2, c.sampleRate * 3.6, c.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); let l = 0; for (let i = 0; i < d.length; i++) { const t = i / d.length; l = lerp(l, R() * 2 - 1, lerp(.5, .06, t)); d[i] = l * Math.pow(1 - t, 2.6); } }
    rev = c.createConvolver(); rev.buffer = ir; rev.connect(gain(.9, master));
    mus = gain(S.music, master); mus.connect(gain(.6, rev));
    nodes.deep = gain(0, water); loop(filt('lowpass', 170, .6, nodes.deep));
    nodes.mid = gain(0, water); loop(filt('bandpass', 420, .5, nodes.mid));
    nodes.surf = gain(0, water); const sf = filt('bandpass', 1300, .6, nodes.surf); loop(sf); const lf = c.createOscillator(), lg = gain(500, sf.frequency); lf.frequency.value = .13; lf.connect(lg); lf.start();
    nodes.hum = gain(0, dry);[54, 108.4, 162].forEach((f, i) => { const o = c.createOscillator(); o.type = i ? 'sine' : 'triangle'; o.frequency.value = f; o.connect(gain([.5, .22, .08][i], nodes.hum)); o.start(); });
    nodes.motor = gain(0, water); { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 74; o.connect(filt('lowpass', 320, 2, nodes.motor)); o.start(); nodes.motorO = o; }
    nodes.sub = gain(0, water); { const f = filt('lowpass', 190, 1.4, nodes.sub);[38, 57.3].forEach((q, i) => { const o = c.createOscillator(); o.type = i ? 'triangle' : 'sawtooth'; o.frequency.value = q; o.connect(gain(i ? .5 : .8, f)); o.start(); if (!i) nodes.subO = o; }); loop(gain(.5, f)); }
    nodes.jet = gain(0, dry); loop(filt('bandpass', 1900, .5, nodes.jet)); loop(filt('highpass', 3800, .4, gain(.4, nodes.jet)));
    // Klangteppich je Zone
    nodes.pad = [[146.8, 220, 277.2, 329.6], [110, 164.8, 246.9, 261.6], [55, 82.4, 116.5, 155.6], [92.5, 138.6, 233.1, 349.2]].map((fs, k) => { const g = gain(0, mus), f = filt('lowpass', [900, 620, 380, 760][k], .4, g); fs.forEach((q, i) => [-1, 1].forEach(d => { const o = c.createOscillator(); o.type = i ? 'triangle' : 'sine'; o.frequency.value = q; o.detune.value = d * 6; const a = gain(.05, f), l = c.createOscillator(), lg2 = gain(.035, a.gain); l.frequency.value = rr(.03, .09); l.connect(lg2); l.start(); o.connect(a); o.start(); })); return g; });
    S.on = true;
  };
  S.setVol = () => { if (!c) return; master.gain.setTargetAtTime(S.vol, c.currentTime, .05); mus.gain.setTargetAtTime(S.music, c.currentTime, .05); };
  S.hush = h => { if (c) master.gain.setTargetAtTime(h ? S.vol * .35 : S.vol, c.currentTime, .25); };
  document.addEventListener('visibilitychange', () => { if (!c) return; if (document.hidden) c.suspend(); else c.resume().catch(() => { }); });
  const tone = (f0, f1, d, v, type = 'sine', to = dry, at = 0, wet = 0) => { if (!c || c.state !== 'running') return; const t = c.currentTime + at, o = c.createOscillator(), g = gain(0, to); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + Math.min(.02, d * .2)); g.gain.exponentialRampToValueAtTime(.0001, t + d); if (wet) g.connect(gain(wet, rev)); o.connect(g); o.start(t); o.stop(t + d + .05); };
  const puff = (f, q, d, v, at = 0, type = 'bandpass', f2) => { if (!c || c.state !== 'running') return; const t = c.currentTime + at, s = c.createBufferSource(), g = gain(0, water), b = filt(type, f, q, g); s.buffer = noiseB; if (f2) { b.frequency.setValueAtTime(f, t); b.frequency.linearRampToValueAtTime(f2, t + d); } g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + d * .3); g.gain.linearRampToValueAtTime(0, t + d); s.connect(b); s.start(t, R() * 3); s.stop(t + d + .05); };
  const blub = (n, v, sp = .5) => { for (let i = 0; i < n; i++) { const f = rr(240, 900); tone(f, f * rr(1.4, 2.1), rr(.04, .11), v * rr(.4, 1), 'sine', water, R() * sp); } };
  S.sfx = {
    pick: () => { tone(520, 780, .09, .16); tone(1040, 1170, .16, .09, 'sine', dry, .06, .3); }, bubble: () => blub(16, .12, .7), step: () => puff(260, 1, .09, .22), click: () => tone(660, 620, .05, .1, 'triangle'), no: () => { tone(200, 150, .16, .16, 'triangle'); },
    craft: () => { [392, 494, 587, 784].forEach((f, i) => tone(f, f, .3, .1, 'triangle', dry, i * .08, .4)); puff(900, .7, .5, .2); }, build: () => { tone(90, 48, .4, .5); puff(300, .6, .8, .6); blub(18, .1, 1.1);[293, 440].forEach((f, i) => tone(f, f, .5, .09, 'triangle', dry, .3 + i * .12, .5)); },
    scan: k => tone(700 + k * 900, 760 + k * 900, .05, .05, 'sine'), found: () => [587, 740, 880, 1175].forEach((f, i) => tone(f, f, .5, .1, 'sine', dry, i * .1, .6)), goal: () => [440, 554, 659, 880].forEach((f, i) => tone(f, f * 1.002, .9, .1, 'triangle', dry, i * .13, .7)),
    hatch: () => { puff(500, .5, 1, .5, 0, 'bandpass', 1600); tone(120, 60, .5, .3); blub(14, .09, .9); }, hurt: () => { tone(170, 60, .3, .5, 'triangle'); puff(500, .6, .3, .6); }, eat: () => [0, .14, .28].forEach(t => puff(1400, 1.2, .08, .4, t)), lamp: () => tone(1500, 900, .03, .07, 'square'), pulse: () => { tone(900, 60, .7, .5, 'sawtooth', water, 0, .8); puff(200, .5, .8, .9); }, low: () => { tone(880, 880, .12, .14, 'square', dry); tone(880, 880, .12, .14, 'square', dry, .2); }, creak: () => { tone(rr(70, 110), rr(50, 65), 1.3, .4, 'sawtooth', water, 0, .7); }, roar: () => tone(130, 45, .9, .5, 'sawtooth', water, 0, .5), splash: () => puff(700, .4, .7, .8, 0, 'bandpass', 2400), vent: () => 0,
    arm: () => { tone(210, 330, .22, .1, 'square', water); tone(330, 180, .2, .1, 'square', water, .26); puff(900, 1, .14, .4, .42); tone(520, 780, .1, .12, 'sine', dry, .5); }, thud: () => { tone(95, 34, .5, .7, 'triangle'); puff(170, .6, .5, .9); tone(340, 210, .5, .07, 'triangle', dry, .02, .8); }, clamp: () => { tone(140, 70, .2, .4, 'square', water); puff(1100, .6, .7, .4, .12, 'bandpass', 400); tone(180, 80, .16, .35, 'square', water, .32); },
    sonar: () => { tone(1320, 1290, 1.6, .16, 'sine', dry, 0, 1.4); tone(1320, 1290, 1.4, .05, 'sine', dry, .9, 1.4); }, alarm: () => { for (let i = 0; i < 2; i++) { tone(392, 523, .42, .13, 'sawtooth', water, i * .95, .4); tone(523, 392, .42, .13, 'sawtooth', water, i * .95 + .45, .4); } }, weld: () => { puff(3400, 1.2, .16, .5); tone(150, 110, .1, .22, 'square', water); }, spark: () => { [0, .05, .13].forEach(t => puff(5200, 2, .04, .6, t)); tone(300, 620, .25, .12, 'triangle', dry, .16); }
  };
  // Gesang des Grabenwanderers
  S.song = v => { if (!c || c.state !== 'running') return; const t = c.currentTime, g = gain(0, water); g.connect(gain(1.4, rev)); const o = c.createOscillator(), o2 = c.createOscillator(), m = c.createOscillator(), mg = gain(9, o.frequency); m.frequency.value = rr(4, 6); m.connect(mg); m.start(t); o.type = 'sine'; o2.type = 'triangle'; const f = rr(70, 120), pts = [f, f * rr(1.4, 2.2), f * rr(1, 1.4), f * rr(.6, .9)]; o.frequency.setValueAtTime(pts[0], t); o2.frequency.setValueAtTime(pts[0] * 1.5, t); pts.slice(1).forEach((q, i) => { o.frequency.exponentialRampToValueAtTime(q, t + (i + 1) * 1.7); o2.frequency.exponentialRampToValueAtTime(q * 1.5, t + (i + 1) * 1.7); }); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * .55, t + 1.3); g.gain.linearRampToValueAtTime(v * .4, t + 3.8); g.gain.linearRampToValueAtTime(0, t + 5.4); o.connect(g); o2.connect(gain(.25, g)); [o, o2].forEach(q => q.start(t)); [o, o2, m].forEach(q => q.stop(t + 5.6)); };
  const SCALE = [[293.7, 329.6, 440, 493.9, 587.3, 740], [220, 261.6, 329.6, 392, 493.9], [110, 116.5, 164.8, 220, 233], [370, 466.2, 554.4, 698.5, 740, 932.3]]; let tAlarm = 1, tDrip = 2;
  // st: {z:[..], dep, inside, power, speed, o2, day, motor, out, surf}
  S.update = (dt, st) => {
    if (!c || c.state !== 'running') return; const t = c.currentTime, set = (g, v, k = .6) => g.gain.setTargetAtTime(v, t, k), ins = st.inside ? 1 : 0;
    set(nodes.deep, (.5 + st.z[2] * .9) * (ins ? .45 : 1)); set(nodes.mid, clamp(.12 + st.speed * .055, 0, .5) * (ins ? .15 : 1), .25); set(nodes.surf, clamp(1 - st.dep / 13) * .55 * (ins ? .2 : 1) + (st.out ? .5 : 0)); water.frequency.setTargetAtTime(st.out ? 9000 : ins ? 700 : lerp(2600, 1100, clamp(st.dep / 120)), t, .3);
    set(nodes.hum, ins * (st.power ? .085 : .012)); set(nodes.motor, st.motor ? .22 : 0, .15); if (st.motor) nodes.motorO.frequency.setTargetAtTime(74 + st.speed * 6, t, .2);
    set(nodes.sub, st.sub ? clamp(.16 + st.sub * .05, 0, .6) : 0, .3); if (st.sub) nodes.subO.frequency.setTargetAtTime(34 + st.sub * 5, t, .3); set(nodes.jet, st.jets ? .07 + st.jets * .035 : 0, .2);
    if (st.alarm && ins && (tAlarm -= dt) < 0) { tAlarm = 5.5; tone(440, 587, .4, .055, 'sawtooth', water, 0, .4); tone(587, 440, .5, .055, 'sawtooth', water, .42, .4); } if (st.z[3] > .4 && (tDrip -= dt) < 0) { tDrip = rr(.7, 4); const f = rr(1100, 2300); tone(f, f * 1.25, .1, .05, 'sine', dry, 0, 2.2); }
    nodes.pad.forEach((g, i) => set(g, (st.z[i] || 0) * (st.title ? .8 : .5), 2.5));
    if ((tNote -= dt) < 0) { tNote = rr(1.6, 6.5) * (1 + st.z[2]); const k = st.z.indexOf(Math.max(...st.z)), sc = SCALE[k], f = sc[R() * sc.length | 0]; const n = R() < .35 ? 2 : 1; for (let i = 0; i < n; i++) tone(f * (i ? 1.5 : 1), f * (i ? 1.5 : 1), 3.2, .055, 'sine', mus, i * .35, k === 3 ? 1.6 : .8); }
    if ((tCrackle -= dt) < 0) { tCrackle = rr(.03, .34) / (.15 + st.z[0]); if (st.z[0] > .15 && !ins) puff(rr(2500, 6500), 3, .012, .22 * st.z[0], 0); }
    if (!ins && !st.out && !st.title && (tBreath -= dt) < 0) { const tight = st.o2 < 12 ? .55 : 1; if (inhale) { puff(900, .9, 1.25 * tight, .17, 0, 'bandpass', 1500); tBreath = 1.7 * tight; } else { blub(9, .05, 1); puff(320, .7, 1.1, .12); tBreath = 2.6 * tight; st.exhale && st.exhale(); } inhale = !inhale; }
  };
}
