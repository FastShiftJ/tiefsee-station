// divers.js – Figuren der Mitspieler: Tauchanzug, Schwimmbewegung, Lampe, Blasen und Namensschild
'use strict';
{
  const { clamp, damp, lerp, angDiff, C, V, GB } = TS, A = TS.atmo, S = TS.station, PI = Math.PI;
  const D = TS.divers = { list: [] }; let scene, box; const show = new Map();
  D.COLORS = [['#FF7A1A', 'Orange'], ['#22C7C0', 'Türkis'], ['#FFD23F', 'Gelb'], ['#FF5D73', 'Koralle'], ['#9BE04A', 'Limette'], ['#A98BFF', 'Violett'], ['#4AA3FF', 'Blau'], ['#F2F2EA', 'Weiß']];
  const deep = h => { const c = C(parseInt(h.slice(1), 16)), m = Math.max(...c), k = .82; return c.map(v => Math.pow(v / m, 1.25) * m * k); }; // kräftiger, damit die Farbe im Wasser nicht ausbleicht
  const SUIT = [[0x243038, 0x33434c], [0x2f4a34, 0x46683c], [0x56626a, 0x8b979c], [0x1c2238, 0x3a4a6e], [0x4a3560, 0x9a88b8]];

  /* ---------- Körperteile, Gelenk jeweils im Ursprung, Blick nach -z ---------- */
  const parts = (color, suit) => {
    const c = deep(color), [dk, md] = SUIT[suit], heavy = suit > 1 ? 1.16 : 1, G = {}, mk = (k, f) => { const g = new GB(); f(g); G[k] = g.build(); };
    const s = 1; // innen beleuchtet
    mk('head', g => { g.ball(.185, 18, { c, s }); g.ball(.15, 18, { at: [0, .005, -.062], sc: [1, .82, 1], c: 0x0a2c38, s }); g.torus(.142, .022, 8, 24, { at: [0, .005, -.115], sc: [1, .82, 1], c: 0xd8dcd6, s }); g.cyl(.036, .046, .09, 12, { at: [.14, .13, -.08], rot: [PI / 2, 0, 0], c: 0x2a3238, s }); g.cyl(.036, .036, .014, 12, { at: [.14, .13, -.13], rot: [PI / 2, 0, 0], c: 0xfff0c8, e: 1.4, s }); g.cyl(.12, .16, .07, 16, { at: [0, -.185, .01], c: 0xd8dcd6, s }); });
    mk('body', g => { const w = heavy; g.add(new THREE.SphereGeometry(.23, 18, 12), { at: [0, -.42, 0], sc: [1.02 * w, 1.05, .74 * w], c: md, s }); g.add(new THREE.SphereGeometry(.19, 16, 10), { at: [0, -.7, 0], sc: [1 * w, 1.05, .78 * w], c: dk, s }); g.torus(.185 * w, .024, 7, 24, { at: [0, -.66, 0], rot: [PI / 2, 0, 0], sc: [1, .78, 1], c, s }); g.box(.17, .13, .06, { at: [0, -.4, -.16 * w], c: 0x2a3238, s }); g.box(.1, .05, .02, { at: [0, -.385, -.195 * w], c: 0x5af0e0, e: .9, s });[-1, 1].forEach(x => { g.ball(.092 * w, 12, { at: [x * .225 * w, -.3, 0], c, s }); g.cyl(.085, .085, .42, 14, { at: [x * .095, -.46, .22], c, s }); g.ball(.085, 12, { at: [x * .095, -.25, .22], sc: [1, .7, 1], c, s }); g.ball(.085, 12, { at: [x * .095, -.67, .22], sc: [1, .5, 1], c: 0x2a3238, s }); g.cyl(.024, .024, .1, 8, { at: [x * .095, -.16, .22], c: 0xd8dcd6, s }); g.tube([[x * .095, -.15, .22], [x * .25, -.14, .1], [x * .15, -.16, -.12]], .016, 10, 6, { c: 0x1a2024, s }); }); });
    mk('arm', g => { g.cyl(.062 * heavy, .054 * heavy, .3, 10, { at: [0, -.15, 0], c: md, s }); g.ball(.056 * heavy, 10, { at: [0, -.3, 0], c: md, s }); g.torus(.06 * heavy, .016, 6, 16, { at: [0, -.29, 0], rot: [PI / 2, 0, 0], c, s }); g.cyl(.052 * heavy, .042, .26, 10, { at: [0, -.42, -.02], rot: [.12, 0, 0], c: md, s }); g.ball(.052, 10, { at: [0, -.58, -.045], sc: [.8, 1.25, .8], c: dk, s }); });
    mk('leg', g => { g.cyl(.088 * heavy, .07 * heavy, .4, 10, { at: [0, -.19, 0], c: md, s }); g.ball(.074 * heavy, 10, { at: [0, -.4, 0], c: md, s }); g.torus(.077 * heavy, .018, 6, 18, { at: [0, -.39, 0], rot: [PI / 2, 0, 0], c, s }); g.cyl(.068 * heavy, .052, .36, 10, { at: [0, -.58, .01], c: md, s }); g.ball(.06, 10, { at: [0, -.79, -.03], sc: [.95, .7, 1.7], c: dk, s }); });
    mk('fin', g => { g.box(.12, .03, .16, { at: [0, -.02, 0], c: 0x2a3238, s }); g.quad([-.06, -.06, 0], [.06, -.06, 0], [.13, -.52, .02], [-.13, -.52, .02], { c, s }); g.quad([-.13, -.52, .02], [.13, -.52, .02], [.06, -.06, 0], [-.06, -.06, 0], { c, s });[-1, 0, 1].forEach(i => g.box(.012, .44, .016, { at: [i * .055, -.29, .008], c: 0x2a3238, s })); });
    mk('tool', g => { g.box(.07, .045, .15, { at: [0, 0, 0], c: 0x2a3238, s }); g.box(.075, .024, .07, { at: [0, .008, -.02], c, s }); g.cyl(.02, .024, .03, 10, { at: [0, .005, -.09], rot: [PI / 2, 0, 0], c: 0xa0fff0, e: 1.4, s }); });
    return G;
  };
  const cache = {}, geo = (c, s) => cache[c + s] || (cache[c + s] = parts(c, s)); let mat;
  const build = p => {
    const o = { p, g: new THREE.Group(), body: new THREE.Group(), m: {}, tilt: 0, ph: Math.random() * 6, br: 2 + Math.random() * 2, k: '', yaw: p.yaw }, add = (k, to, x, y, z) => { const m = new THREE.Mesh(undefined, mat); m.position.set(x, y, z); to.add(m); o.m[k] = m; return m; };
    add('head', o.g, 0, 0, 0); o.g.add(o.body); add('body', o.body, 0, 0, 0); add('armL', o.body, -.25, -.3, 0); add('armR', o.body, .25, -.3, 0); add('legL', o.body, -.1, -.8, 0); add('legR', o.body, .1, -.8, 0); add('finL', o.m.legL, 0, -.8, -.03); add('finR', o.m.legR, 0, -.8, -.03); add('tool', o.m.armR, 0, -.62, -.06).rotation.x = -PI / 2;
    const t = o.tag = document.createElement('div'); box.append(t); scene.add(o.g); return o;
  };
  const dress = o => { const p = o.p, st = p.s ? p.s.eq.suit : p.suit || 0, k = p.color + st; if (o.k !== k) { o.k = k; const G = geo(p.color, st); for (const n in o.m) o.m[n].geometry = G[n.replace(/[LR]$/, '')]; o.tag.style.setProperty('--c', p.color); } const t = p.name + (p.bot ? ' (Autopilot)' : ''); if (o.t !== t) { o.t = t; o.tag.textContent = t; } };
  D.init = sc => { scene = sc; box = document.getElementById('names'); mat = TS.mat({}, { gloss: .35, side: THREE.DoubleSide }); };
  // Welche Taucher zu sehen sind; bekannte Figuren bleiben bestehen
  D.set = list => { D.list = list; for (const [p, o] of show) if (!list.includes(p)) { scene.remove(o.g); o.tag.remove(); show.delete(p); } for (const p of list) if (!show.has(p)) show.set(p, build(p)); };

  const v = V(), f = V();
  D.update = (dt, clk, cam) => {
    for (const o of show.values()) {
      const p = o.p, ins = p.s && p.s.inside, dist = p.P.distanceTo(cam.position); dress(o); o.g.visible = dist < 130 && dist > .75; // nicht in fremde Helme blicken
      o.tag.hidden = true; if (!o.g.visible) continue;
      const sp = p.speed, B = ins && S.bases[p.s.base], ride = p.s && p.s.ride, ma = ride ? TS.sub.mat : ins ? (B && B.on ? S.mOn : S.mOff) : mat; if (o.ma !== ma) { o.ma = ma; for (const n in o.m) o.m[n].material = ma; }
      o.g.position.copy(p.P); const by = ride ? TS.sub.yaw : p.yaw; o.m.head.rotation.y = ride ? clamp(angDiff(by, p.yaw), -1.2, 1.2) : 0; o.yaw += angDiff(o.yaw, by) * (1 - Math.exp(-14 * dt)); o.g.rotation.y = o.yaw; o.m.head.rotation.x = clamp(p.pitch, -1.1, 1.1);
      // Schwimmend liegt der Körper hinter dem Kopf, in Ruhe und in der Station steht er aufrecht
      o.tilt = damp(o.tilt, ins || ride ? 0 : lerp(.24, 1, clamp(sp / 2.4)), 3, dt); o.body.rotation.x = o.tilt * (-PI / 2 + clamp(p.pitch, -1.2, 1.2) * .9) + (ins ? 0 : Math.sin(clk * .9 + o.ph) * .05); o.body.rotation.z = ins ? 0 : Math.sin(clk * .7 + o.ph) * .05;
      o.ph += dt * (ins ? sp * 3.2 : 1.6 + Math.min(sp, 6) * 1.7); const w = ins ? Math.min(sp * .25, .6) : lerp(.14, .42, clamp(sp / 3)), a = Math.sin(o.ph) * w, m = o.m;
      m.legL.rotation.x = a - (ins ? 0 : .05); m.legR.rotation.x = -a - (ins ? 0 : .05); m.finL.visible = m.finR.visible = !ins; m.finL.rotation.x = .25 + Math.sin(o.ph - 1.1) * w * 1.3; m.finR.rotation.x = .25 - Math.sin(o.ph - 1.1) * w * 1.3;
      o.ar = damp(o.ar || 0, p.scan ? 1 : 0, 8, dt); o.mo = damp(o.mo || 0, p.motor ? 1 : 0, 6, dt); const rest = ins ? a * -.8 : -.25 + Math.sin(clk * .8 + o.ph * .2) * .12, point = PI / 2 + p.pitch - o.body.rotation.x;
      m.armR.rotation.x = lerp(rest, point, Math.max(o.ar, o.mo)); m.armL.rotation.x = lerp(ins ? a * .8 : rest, point, o.mo); m.armR.rotation.z = lerp(.16 + (ins ? 0 : .12), 0, Math.max(o.ar, o.mo)); m.armL.rotation.z = -lerp(.16 + (ins ? 0 : .12), 0, o.mo); m.tool.visible = !ins && !p.bot;
      if (ride) { m.legL.rotation.x = 1.15; m.legR.rotation.x = 1.05; m.finL.visible = m.finR.visible = m.tool.visible = false; m.armL.rotation.x = m.armR.rotation.x = ride === 1 ? .95 : .5; tag(o, p, dist, cam); continue; }
      f.set(-Math.sin(o.yaw) * Math.cos(p.pitch), Math.sin(p.pitch), -Math.cos(o.yaw) * Math.cos(p.pitch));
      if (p.lamp && !ins) A.addGlow(p.P.x + f.x * .3, p.P.y + .13 + f.y * .3, p.P.z + f.z * .3, [1, .93, .75], 1.5, .9); if (p.scan && !ins) A.addGlow(p.P.x + f.x * .75, p.P.y - .3 + f.y * .7, p.P.z + f.z * .75, [.3, 1, .9], .7, .8);
      if (!ins && dist < 60 && p.P.y < -.4 && (o.br -= dt) < 0) { o.br = 3.6 + Math.random(); for (let i = 0; i < 8; i++) A.bubble(p.P.x + f.x * .25 + (Math.random() - .5) * .2, p.P.y - .06, p.P.z + f.z * .25 + (Math.random() - .5) * .2, .012 + Math.random() * .024); }
      if (p.motor && dist < 50 && Math.random() < dt * 14) A.bubble(p.P.x, p.P.y - .3, p.P.z, .015, .7);
      tag(o, p, dist, cam);
    }
  };
  // Namensschild
  const tag = (o, p, dist, cam) => {
      if (p.s && p.s.ride && TS.sim.me.s.ride) return; // an Bord kennt man sich
      v.copy(p.P); v.y += .42; v.project(cam); if (v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 && dist < 70 && !TS.ui.open) { o.tag.hidden = false; o.tag.style.transform = `translate(-50%,-100%) translate(${((v.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - v.y) / 2 * innerHeight).toFixed(1)}px)`; o.tag.style.opacity = clamp(1.25 - dist / 70, .35, 1); }
  };
  // Lampen der anderen beleuchten Boden und Tiere vor ihnen
  D.lights = out => { for (const p of D.list) if (p.lamp && !(p.s && (p.s.inside || p.s.ride))) out.push([p.P.x + p.dir.x * 4.5, p.P.y + p.dir.y * 4.5, p.P.z + p.dir.z * 4.5, 13, 1.1, 1.02, .85]); };

  /* ---------- Titelbild: alle aus dem Raum schweben vor der Kamera ---------- */
  let crew = [], ghosts = []; const r = V(), u = V();
  D.crew = list => { crew = list; ghosts = crew.map((q, i) => { const o = ghosts.find(x => x.id === q.id) || { id: q.id, P: V(), dir: V(0, 0, -1), yaw: 0, pitch: 0, speed: 0, lamp: false, scan: false, motor: false, suit: 0 }; return Object.assign(o, { name: q.name, color: q.color, i }); }); D.set(ghosts); };
  D.lineup = (cam, clk) => {
    if (D.list !== ghosts) D.set(ghosts); if (!ghosts.length) return; f.set(0, 0, -1).applyQuaternion(cam.quaternion); r.set(1, 0, 0).applyQuaternion(cam.quaternion); u.set(0, 1, 0); const wide = cam.aspect > 1, n = ghosts.length;
    ghosts.forEach((o, i) => { const x = wide ? 1.1 + i * .95 : (i - (n - 1) / 2) * .8, d = 4.6 + (i % 2) * .7; o.P.copy(cam.position).addScaledVector(f, d).addScaledVector(r, x).addScaledVector(u, (wide ? .55 : 1.5) + Math.sin(clk * .8 + i * 1.7) * .09 - (i % 2) * .15); o.P.y = Math.max(o.P.y, TS.world.height(o.P.x, o.P.z) + 1.8); o.yaw = Math.atan2(-(cam.position.x - o.P.x), -(cam.position.z - o.P.z)) + .3 * Math.sin(clk * .4 + i); o.pitch = .05; });
  };
}
