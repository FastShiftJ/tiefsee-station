// sub.js – U-Boot „Orka“: Modell, Plätze, Fahrwerte und Regeln. Die Lage gibt die Person am Steuer vor
// Zustand in g.sub: { x, y, z, yaw, hp, en, eq: {hull, motor, akku, arm, sonar}, paint, dock: Station oder -1 }
'use strict';
{
  const { clamp, damp, angDiff, V, GB, C, mixC } = TS, W = TS.world, S = TS.station, A = TS.atmo, PI = Math.PI;
  const B = TS.sub = { yaw: 0, pitch: 0, roll: 0, speed: 0, R: 1.95, SEATS: 4 };
  // Plätze im Boot, Blick nach -z, Ursprung ist der Kopf der Person am Steuer
  const SEAT = [null, [0, 0, 0], [-.62, .12, 1.45], [.62, .12, 1.45], [0, .16, 2.45]];
  const g = () => TS.g;
  B.at = seat => B.players().find(p => p.s.ride === seat); B.players = () => TS.sim.players; B.pilot = () => B.at(1);
  B.fresh = (x, y, z, dock) => ({ x, y, z, yaw: 0, hp: 100, en: 100, eq: { hull: 0, motor: 0, akku: 0, arm: 0, sonar: 0 }, paint: 0, dock });
  B.eMax = () => g().sub.eq.akku ? 220 : 110; B.limit = () => TS.HULL[g().sub.eq.hull]; B.top = () => (g().sub.eq.motor ? 9.4 : 6.4) * (g().sub.en > 0 ? 1 : .3);
  // Ankerplatz auf dem Dach des Docks
  B.dockMod = b => S.mods.find(m => m.t === 'dock' && (b === undefined || m.b === b));
  B.berth = m => { const p = S.pos(m); return [p[0], p[1] + 6, p[2] - 1.2]; };
  B.seat = (n, out) => { const s = SEAT[n] || SEAT[2], u = g().sub, c = Math.cos(B.yaw), i = Math.sin(B.yaw); return out.set(u.x + s[0] * c + s[2] * i, u.y + s[1] - s[2] * Math.sin(B.pitch), u.z - s[0] * i + s[2] * c); };
  // Freier Platz neben dem Boot zum Aussteigen
  B.beside = n => { const u = g().sub, p = V(); for (let k = 0; k < 12; k++) { const a = B.yaw + PI / 2 + (n % 2 ? PI : 0) + k * .52, r = 3.1 + (k > 5 ? 1 : 0); p.set(u.x + Math.cos(a) * r, u.y + .3, u.z - Math.sin(a) * r); const y = p.y; W.free(p, .9); if (Math.abs(p.y - y) < 2.4 && S.solids.every(o => Math.hypot(o.x - p.x, o.y - p.y, o.z - p.z) > o.r + .5)) return [p.x, p.y, p.z]; } return [u.x + Math.sin(B.yaw) * 4, Math.min(u.y + 3.4, -.4), u.z + Math.cos(B.yaw) * 4]; };
  B.dockNear = () => { const u = g().sub; return S.mods.find(m => { if (m.t !== 'dock') return false; const b = B.berth(m); return Math.hypot(b[0] - u.x, b[1] - u.y, b[2] - u.z) < 12; }); };
  B.near = P => { const u = g().sub; return u ? Math.hypot(u.x + Math.sin(B.yaw) * .8 - P.x, u.y - P.y, u.z + Math.cos(B.yaw) * .8 - P.z) : 99; };

  // Auf allen Geräten: Boot folgt dem Steuer, Mitfahrende folgen dem Boot
  const v = V(); B.last = V();
  B.step = dt => {
    const u = g().sub; if (!u) return; const p = B.pilot();
    if (p && !(u.dock >= 0)) { u.x = p.P.x; u.y = p.P.y; u.z = p.P.z; const d = angDiff(B.yaw, p.yaw); B.yaw += d * (1 - Math.exp(-2.6 * dt)); B.roll = damp(B.roll, clamp(-d * .5, -.35, .35) * clamp(B.speed / 3), 3, dt); B.pitch = damp(B.pitch, clamp(p.pitch, -.7, .7) * clamp(B.speed / 3, .15, 1), 2.2, dt); u.yaw = B.yaw; }
    else { if (u.dock >= 0) { const m = B.dockMod(u.dock); if (m) { const b = B.berth(m); u.x = b[0]; u.y = b[1]; u.z = b[2]; } u.yaw = 0; } B.yaw += angDiff(B.yaw, u.yaw) * (1 - Math.exp(-3 * dt)); B.pitch = damp(B.pitch, 0, 2, dt); B.roll = damp(B.roll, 0, 2, dt); }
    v.set(u.x, u.y, u.z); if (dt > 0) B.speed = damp(B.speed, Math.min(B.last.distanceTo(v) / dt, 14), 6, dt); B.last.copy(v);
    for (const q of B.players()) if (q.s.ride > 1 || q.s.ride && u.dock >= 0) B.seat(q.s.ride, q.P);
  };
  // Beim Gastgeber und allein: Energie, Druck, Laden
  let creak = 0;
  B.rules = dt => {
    const SIM = TS.sim, u = g().sub; if (!u) return; const p = B.pilot(), M = u.dock >= 0 && S.bases[u.dock], crew = B.players().filter(q => q.s.ride);
    if (M) { const k = M.on ? 1 : .12; u.en = Math.min(B.eMax(), u.en + dt * 5 * k); u.hp = Math.min(100, u.hp + dt * 2.5 * k); return; }
    if (p) { if (B.speed > .5) { const d = B.speed * dt; u.en -= dt * (.12 + B.speed * .026); g().stat.sub = (g().stat.sub || 0) + d; } if (p.lamp) u.en -= dt * .06; } if (crew.length) u.en -= dt * .02; u.en = clamp(u.en, 0, B.eMax());
    const over = -u.y - B.limit(); if (over > 0) { u.hp -= dt * (1.6 + over * .3); if ((creak -= dt) < 0) { creak = 1.4; crew.forEach(q => q.say('sfx', 'creak')); } } if (u.hp <= 0) B.lost('Der Druck hat die Hülle der „Orka“ eingedrückt.');
  };
  B.hurt = (n, by) => { const u = g().sub; if (!u || u.dock >= 0) return; u.hp -= n; B.players().filter(q => q.s.ride).forEach(q => { q.say('sfx', 'thud'); q.say('jolt', 1); q.say('toast', by); }); if (u.hp <= 0) B.lost('Die „Orka“ hat zu viele Treffer abbekommen.'); else B.sync(); };
  // Boot verloren: Alle werden gerettet, das Boot treibt an seinen Ankerplatz zurück
  B.lost = why => { const u = g().sub, m = B.dockMod(), crew = B.players().filter(q => q.s.ride); crew.forEach(q => { q.s.ride = 0; TS.sim.die(q, why + ' Das Boot hat sich mit letzter Kraft zum Dock gerettet.'); }); Object.assign(u, { hp: 30, en: Math.max(u.en, 15), dock: m ? m.b : -1 }); if (!m) { const h = S.pos(S.mods[0]); Object.assign(u, { x: h[0] + 9, y: h[1] + 3, z: h[2] }); } B.sync(); };
  B.sync = () => { const u = g().sub; TS.sim.emit('boat', u && JSON.parse(JSON.stringify(u, (k, q) => typeof q === 'number' ? Math.round(q * 100) / 100 : q))); };

  /* ---------- Modell ---------- */
  const HULLC = 0xe4e8e2, HULLD = 0xa4b0b0, DARK = 0x2a3238, IN = 0x8f9a9c;
  const hull = paint => {
    const g = new GB(), gl = new GB(), seg = 28, P = [[-.62, 1.28], [-.2, 1.42], [.5, 1.5], [1.5, 1.5], [2.5, 1.44], [3.2, 1.2], [3.9, .74], [4.4, .3]], cy = -.18;
    const pt = (i, z, r) => { const a = i / seg * PI * 2; return [Math.sin(a) * r, cy + Math.cos(a) * r, z]; }, nn = (i, s, dr = 0) => { const a = i / seg * PI * 2, l = Math.hypot(1, dr); return [Math.sin(a) * s / l, Math.cos(a) * s / l, -dr * s / l]; };
    for (let j = 0; j < P.length - 1; j++) for (let i = 0; i < seg; i++) {
      const [z0, r0] = P[j], [z1, r1] = P[j + 1], dr = (r1 - r0) / (z1 - z0), a = (i + .5) / seg * 360, side = a > 62 && a < 104 || a > 256 && a < 298; const win = (j === 2 || j === 3) && side;
      const c = a > 28 && a < 332 && (a < 62 || a > 298) ? C(paint) : a > 104 && a < 256 ? C(HULLD) : C(HULLC);
      if (win) { gl.quad(pt(i, z0, r0), pt(i, z1, r1), pt(i + 1, z1, r1), pt(i + 1, z0, r0), { n: [nn(i, 1), nn(i, 1), nn(i + 1, 1), nn(i + 1, 1)] }); continue; }
      g.quad(pt(i, z0, r0), pt(i, z1, r1), pt(i + 1, z1, r1), pt(i + 1, z0, r0), { c, n: [nn(i, 1, dr), nn(i, 1, dr), nn(i + 1, 1, dr), nn(i + 1, 1, dr)] });
      if (j < 5) g.quad(pt(i + 1, z0, r0 - .07), pt(i + 1, z1, r1 - .07), pt(i, z1, r1 - .07), pt(i, z0, r0 - .07), { c: a > 120 && a < 240 ? 0x4a5458 : IN, s: 1, n: [nn(i + 1, -1), nn(i + 1, -1), nn(i, -1), nn(i, -1)] });
    }
    // Rückwand innen, Bugkuppel, Spanten
    for (let i = 0; i < seg; i++) g.quad([0, cy, 3.18], pt(i, 3.18, 1.15), pt(i + 1, 3.18, 1.15), [0, cy, 3.18], { c: IN, s: 1, n: Array(4).fill([0, 0, -1]) });
    { const n = 9, q = (i, k) => { const t = k / n * 1.36, r = Math.cos(t) * 1.28, z = -.62 - Math.sin(t) * 1.34; return pt(i, z, r); }, m = (i, k) => { const t = k / n * 1.36, a = i / seg * PI * 2; return [Math.sin(a) * Math.cos(t), Math.cos(a) * Math.cos(t), -Math.sin(t)]; }; for (let i = 0; i < seg; i++) for (let k = 0; k < n; k++) gl.quad(q(i, k + 1), q(i, k), q(i + 1, k), q(i + 1, k + 1), { n: [m(i, k + 1), m(i, k), m(i + 1, k), m(i + 1, k + 1)] }); }
    g.torus(1.3, .085, 8, 36, { at: [0, cy, -.62], c: paint }); g.torus(1.235, .035, 6, 36, { at: [0, cy, -.6], c: DARK, s: 1 });
    [.42, 1.5, 2.5].forEach(z => g.torus(1.51, .045, 6, 36, { at: [0, cy, z], c: DARK })); [.48, 1.5, 2.5].forEach(z => g.torus(1.42, .035, 6, 30, { at: [0, cy, z], c: 0x6f7c80, s: 1 }));
    // Turm mit Luke, Leitwerk, Schraubenring, Ballast
    g.cyl(.5, .62, .55, 20, { at: [0, 1.45, 1.35], c: paint }); g.cyl(.4, .4, .07, 18, { at: [0, 1.76, 1.35], c: DARK }); g.torus(.3, .035, 6, 20, { at: [0, 1.82, 1.35], rot: [PI / 2, 0, 0], c: 0xd8dcd6 }); g.cyl(.025, .03, .9, 6, { at: [.28, 2.1, 1.65], c: 0xd8dcd6 }); g.ball(.06, 8, { at: [.28, 2.58, 1.65], c: 0xff5a20, e: 2.4 });
    [-1, 1].forEach(s => { g.cyl(.3, .3, 3.4, 16, { at: [s * 1.32, -1.28, 1.35], rot: [PI / 2, 0, 0], c: HULLC }); g.ball(.3, 14, { at: [s * 1.32, -1.28, -.35], sc: [1, 1, 1.2], c: paint }); g.ball(.3, 14, { at: [s * 1.32, -1.28, 3.05], sc: [1, 1, 1.4], c: DARK }); g.box(1.2, .07, .7, { at: [s * .95, cy, 3.85], rot: [0, s * -.25, 0], c: paint }); g.box(.5, .12, .22, { at: [s * 1.02, -1.0, .4], rot: [0, 0, s * .8], c: DARK }); g.box(.5, .12, .22, { at: [s * 1.02, -1.0, 2.3], rot: [0, 0, s * .8], c: DARK }); g.cyl(.17, .13, .24, 14, { at: [s * .82, -1.0, -.72], rot: [PI / 2, 0, 0], c: DARK }); g.cyl(.14, .14, .03, 14, { at: [s * .82, -1.0, -.86], rot: [PI / 2, 0, 0], c: 0xfff2d0, e: 1.6 }); });
    g.box(.08, 1.3, .75, { at: [0, .75, 3.85], rot: [-.2, 0, 0], c: paint }); g.torus(.74, .07, 8, 30, { at: [0, cy, 4.35], c: DARK }); for (let i = 0; i < 4; i++) g.box(.05, .62, .16, { at: [Math.sin(i * PI / 2 + .78) * .45, cy + Math.cos(i * PI / 2 + .78) * .45, 4.3], rot: [0, 0, -(i * PI / 2 + .78)], c: DARK });
    // Cockpit: Pult, Hebel, Sitze
    g.box(1.75, .1, .42, { at: [0, -.74, -.92], rot: [.25, 0, 0], c: DARK, s: 1 }); g.box(1.7, .34, .16, { at: [0, -.94, -.8], c: 0x4a5458, s: 1 });
    [[-.52, 0x36d0e0], [0, 0xff9a3a], [.52, 0x8ae04a]].forEach(([x, c]) => { g.box(.42, .02, .24, { at: [x, -.675, -.94], rot: [.25, 0, 0], c: mixC(C(c), C(0x06222c), .8), e: .8, s: 1 }); for (let i = 0; i < 6; i++) g.box(.03, .012, .04 + .13 * Math.abs(Math.sin(i * 1.7 + x * 5)), { at: [x - .15 + i * .06, -.66, -.93], rot: [.25, 0, 0], c, e: 1.3, s: 1 }); });
    [-1, 1].forEach(s => { g.cyl(.022, .03, .3, 8, { at: [s * .3, -.66, -.6], rot: [.35, 0, 0], c: 0xb9c1bd, s: 1 }); g.ball(.05, 10, { at: [s * .3, -.53, -.55], c: paint, s: 1 }); });
    [[0, .32], [-.62, 1.77], [.62, 1.77], [0, 2.72]].forEach(([x, z], i) => { const y = i ? .1 : 0; g.box(.5, .1, .46, { at: [x, y - .86, z - .1], c: paint, s: 1 }); g.box(.5, .66, .1, { at: [x, y - .5, z + .18], rot: [.12, 0, 0], c: 0x3a464c, s: 1 }); g.box(.36, .14, .1, { at: [x, y - .1, z + .23], c: 0x3a464c, s: 1 }); g.cyl(.07, .12, .4, 8, { at: [x, y - 1.1, z - .1], c: DARK, s: 1 }); });
    g.box(1.6, .03, 3.4, { at: [0, -1.32, 1.4], c: 0x3c464a, s: 1 }); g.tube([[-.95, .72, -.2], [-.98, .74, 1.5], [-.95, .7, 3]], .025, 6, 5, { c: 0xffe2b0, e: 1.3, s: 1 }); g.tube([[.95, .72, -.2], [.98, .74, 1.5], [.95, .7, 3]], .025, 6, 5, { c: 0xffe2b0, e: 1.3, s: 1 });
    return [g.build(), gl.build()];
  };
  const prop = () => { const g = new GB(); for (let i = 0; i < 4; i++) g.box(.15, .62, .04, { at: [Math.sin(i * PI / 2) * .36, Math.cos(i * PI / 2) * .36, 0], rot: [.5 * Math.cos(i * PI / 2), .5 * Math.sin(i * PI / 2), -i * PI / 2], c: 0xc8a050 }); g.ball(.13, 10, { c: 0x2a3238 }); return g.build(); };
  const armGeo = () => { const g = new GB(); g.cyl(.07, .09, .8, 10, { at: [0, 0, -.4], rot: [PI / 2, 0, 0], c: 0xb9c1bd }); g.ball(.11, 10, { c: 0xf0590c }); g.ball(.1, 10, { at: [0, 0, -.82], c: 0xf0590c }); [0, 1, 2].forEach(i => { const a = i / 3 * 6.28; g.tube([[Math.cos(a) * .05, Math.sin(a) * .05, -.86], [Math.cos(a) * .2, Math.sin(a) * .2, -1.05], [Math.cos(a) * .06, Math.sin(a) * .06, -1.3]], .026, 6, 6, { c: 0x4a5458 }); }); return g.build(); };
  let mat; B.geo = hull;
  B.init = scene => { B.scene = scene; mat = TS.mat({ HULL: 1 }, { gloss: .55, side: THREE.DoubleSide }); mat.uniforms.uPower = { value: 1 }; B.mat = mat; const o = B.o = new THREE.Group(); o.rotation.order = 'YXZ'; B.hullM = new THREE.Mesh(undefined, mat); B.glassM = new THREE.Mesh(undefined, S.mGlass); B.glassM.renderOrder = 7; B.prop = new THREE.Mesh(prop(), mat); B.prop.position.set(0, -.18, 4.35); B.arm = new THREE.Mesh(armGeo(), mat); B.arm.position.set(.55, -1.35, -.7); o.add(B.hullM, B.glassM, B.prop, B.arm); o.visible = false; scene.add(o); };
  let skin = -1; B.grab = 0;
  B.draw = (dt, clk, cam) => {
    const u = g() && g().sub, o = B.o; if (!u || !TS.game.playing) { o.visible = false; return; }
    if (skin !== u.paint) { skin = u.paint; const [a, b] = hull(TS.PAINT[skin][1]); if (B.hullM.geometry) { B.hullM.geometry.dispose(); B.glassM.geometry.dispose(); } B.hullM.geometry = a; B.glassM.geometry = b; }
    o.position.set(u.x, u.y + (u.dock >= 0 ? 0 : Math.sin(clk * .8) * .03), u.z); o.rotation.set(B.pitch, B.yaw, B.roll); o.visible = o.position.distanceTo(cam.position) < 150; if (!o.visible) return;
    mat.uniforms.uPower.value = damp(mat.uniforms.uPower.value, u.en > 0 ? .75 : .05, 3, dt); B.prop.rotation.z += dt * (B.speed * 5 + (B.pilot() ? .8 : 0)); B.arm.visible = !!u.eq.arm; B.grab = Math.max(0, B.grab - dt * 1.6); const k = Math.sin(clamp(B.grab) * PI); B.arm.rotation.set(-.42 + k * .45, -.1 + k * .15, 0); B.arm.scale.z = 1 + k * 1.3;
    const p = B.pilot(), own = TS.sim.me.s.ride; if (p && p.lamp && u.en > 0 && !own) [-.82, .82].forEach(x => { v.set(x, -1, -1).applyEuler(o.rotation).add(o.position); A.addGlow(v.x, v.y, v.z, [1, .95, .8], 2.4, .9); });
    if (B.speed > 1.2 && u.y < -1 && Math.random() < dt * B.speed * 4) { v.set((Math.random() - .5) * .7, -.18 + (Math.random() - .5) * .7, 4.7).applyEuler(o.rotation).add(o.position); A.bubble(v.x, v.y, v.z, .02 + Math.random() * .03, .5); }
  };
  // Scheinwerfer beleuchtet für andere die Umgebung vor dem Boot
  B.lights = out => { const p = B.pilot(), u = g().sub; if (u && p && p.lamp && u.en > 0 && p !== TS.sim.me) { const c = Math.cos(B.pitch); out.push([u.x - Math.sin(B.yaw) * c * 9, u.y + Math.sin(B.pitch) * 9, u.z - Math.cos(B.yaw) * c * 9, 22, 1.7, 1.6, 1.35]); } };
}
