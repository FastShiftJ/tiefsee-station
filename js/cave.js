// cave.js – Kristallgrotten unter dem Graben: Hohlraumform, Netz, Bewuchs, Rohstoffe und das Wrack der „Meridian“
'use strict';
{
  const { clamp, lerp, smooth, rng, noise, C, mixC, V, GB, rockGeo } = TS, W = TS.world, PI = Math.PI;
  const SX = 120, SZ = -360, RIM = 13; // Schacht im Grabenboden
  // Hallen: Mitte, Halbachsen, Farbe des Kristalllichts
  const HALLS = [
    { x: 126, y: -214, z: -346, r: [19, 10.5, 16], c: [.25, .85, .75], n: 9 }, { x: 80, y: -224, z: -322, r: [25, 15, 20], c: [1, .32, .72], n: 17 },
    { x: 172, y: -228, z: -322, r: [24, 14, 19], c: [1, .55, .2], n: 11 }, { x: 126, y: -240, z: -290, r: [24, 12, 16], c: [.5, .34, 1], n: 12 }
  ];
  const TUNNEL = [[120, -168, -360, 124, -207, -352, 6.6], [126, -216, -346, 92, -222, -330, 6.2], [126, -216, -346, 162, -224, -330, 6.2], [82, -228, -320, 108, -238, -297, 5.8], [170, -232, -320, 144, -240, -297, 5.8]];
  const K = W.cave = { x: SX, z: SZ, halls: HALLS, lights: [], center: V(126, -224, -322), route: [[126, -214, -346], [92, -221, -330], [78, -226, -320], [100, -235, -302], [126, -240, -290], [148, -239, -300], [174, -230, -320], [158, -222, -332]] };

  // Freier Raum: positiv im Hohlraum, etwa Abstand zur Wand
  const smax = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * .25; };
  const dist = K.d = (x, y, z) => {
    let d = -99;
    for (const h of HALLS) { const [a, b, c] = h.r, px = x - h.x, py = y - h.y, pz = z - h.z, k0 = Math.hypot(px / a, py / b, pz / c), k1 = Math.hypot(px / a / a, py / b / b, pz / c / c); d = smax(d, k1 > 1e-5 ? -k0 * (k0 - 1) / k1 : b, 5); }
    for (const [ax, ay, az, bx, by, bz, r] of TUNNEL) { const dx = bx - ax, dy = by - ay, dz = bz - az, t = clamp(((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz)); d = smax(d, r - Math.hypot(x - ax - dx * t, y - ay - dy * t, z - az - dz * t), 5); }
    return Math.abs(d) < 9 ? d + noise(x * .11 + y * .07, z * .11 - y * .09) * 1.7 + noise(x * .29 - y * .2, z * .29 + y * .17) * .6 : d;
  };
  const near = (x, y, z) => y < -164 && x > 44 && x < 206 && z > -382 && z < -262;
  const grad = (x, y, z, o) => { const e = .5; o.set(dist(x + e, y, z) - dist(x - e, y, z), dist(x, y + e, z) - dist(x, y - e, z), dist(x, y, z + e) - dist(x, y, z - e)); return o.lengthSq() > 1e-9 ? o.normalize() : o.set(0, 1, 0); };
  K.near = p => near(p.x, p.y, p.z);
  // Anteil 0..1: wie weit ein Punkt in der Grotte steckt
  K.inside = p => near(p.x, p.y, p.z) && dist(p.x, p.y, p.z) > -4 ? smooth(1, 14, W.height(p.x, p.z) - p.y) : 0;
  W.zoneAt = p => K.inside(p) > .5 ? 3 : W.zoneId(p.x, p.z);
  const _g = V();
  // Hält eine Kugel mit Radius r im freien Wasser: über dem Grund oder im Hohlraum. Liefert die Richtung der Korrektur (1 Boden, 2 Wand)
  W.free = (p, r) => {
    let h = W.height(p.x, p.z) + r; if (p.y >= h) return 0; if (!near(p.x, p.y, p.z)) { p.y = h; return 1; }
    for (let i = 0; i < 3; i++) { const d = dist(p.x, p.y, p.z); if (d >= r) return i ? 2 : 0; if (h - p.y < r - d) { p.y = h; return 1; } p.addScaledVector(grad(p.x, p.y, p.z, _g), r - d + .01); h = W.height(p.x, p.z) + r; }
    return 2;
  };
  // Boden oder Decke senkrecht suchen
  const probe = (x, y, z, dir) => { if (dist(x, y, z) < .5) return null; for (let i = 0; i < 80; i++) { y += dir * .4; if (dist(x, y, z) < .05) return y; } return null; };

  /* ---------- Bewuchs und Kristalle ---------- */
  const Q = rng(901), qq = (a, b) => a + Q() * (b - a);
  const spike = (g, at, h, r, rot, c, c2, e) => { const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)); m.setPosition(...at); g.add(new THREE.CylinderGeometry(r * .82, r, h, 6), { m, at: [0, h / 2, 0], c: (x, y, z, lx, ly) => mixC(C(c), C(c2), clamp(ly / h + .5)), e }); g.add(new THREE.ConeGeometry(r * .82, r * 1.9, 6), { m, at: [0, h + r * .95, 0], c: c2, e: e * 1.25 }); };
  const GEO = {
    kristall() { const g = new GB(); for (let i = 0; i < 9; i++) { const a = i * 2.4, t = i ? qq(.25, .85) : 0, d = i ? .35 : 0; spike(g, [Math.cos(a) * d, -.15, Math.sin(a) * d], i ? qq(.6, 1.5) : 2.1, i ? qq(.09, .19) : .24, [Math.sin(a) * t, 0, -Math.cos(a) * t], 0xb8b8c8, 0xffffff, .5); } g.add(rockGeo(.6, 2, .5, 41, .45), { c: 0x2a2434 }); return g.build(); },
    schleier() { const g = new GB(); for (let i = 0; i < 9; i++) { const a = i * 2.4, r = .1 + Math.sqrt(i) * .13, L = qq(1.4, 3.4), x = Math.cos(a) * r, z = Math.sin(a) * r; for (let k = 0; k < 6; k++) { const y0 = -k / 6 * L, y1 = -(k + 1) / 6 * L, w = .03 + .02 * (k % 2); g.quad([x - w, y0, z], [x + w, y0, z], [x + w, y1, z], [x - w, y1, z], { c: 0x6fd8c8, e: .1 + k * .1, s: (px, py) => Math.pow(-py / 3.4, 1.4) * .22 }); } g.ball(.055, 6, { at: [x, -L, z], c: 0xb8fff0, e: 1.6, s: Math.pow(L / 3.4, 1.4) * .22 }); } return g.build(); },
    kelch() { const g = new GB(); for (let i = 0; i < 5; i++) { const a = i * 2.1, d = i ? qq(.2, .5) : 0, h = qq(.3, .9), r = qq(.14, .26), x = Math.cos(a) * d, z = Math.sin(a) * d; g.tube([[x * .6, -.05, z * .6], [x, h * .6, z], [x, h, z]], .028, 4, 5, { c: 0x4a3a5c, s: .01 }); g.add(new THREE.LatheGeometry([[.02, 0], [r * .55, r * .25], [r, r * .95], [r * 1.18, r * 1.15]].map(p => new THREE.Vector2(...p)), 9), { at: [x, h, z], c: (px, py, pz, lx, ly) => mixC(C(0x7a2a9a), C(0xffa8e0), clamp(ly / r)), e: (px, py, pz, lx, ly) => .12 + .75 * clamp(ly / r), s: .01 }); g.ball(r * .3, 7, { at: [x, h + r * .4, z], c: 0xfff0b0, e: 1.4, s: .01 }); } return g.build(); },
    tropf() { const g = new GB(), n = 9; for (let j = 0; j < 3; j++) { const x = j ? qq(-.5, .5) : 0, z = j ? qq(-.5, .5) : 0, h = j ? qq(.7, 1.6) : 3, r0 = j ? .24 : .5; let py = -.4; for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + 1) / n, r = t => r0 * Math.pow(1 - t, 1.25) * (1 + .13 * Math.sin(t * 26 + j)) + .012, hh = h / n; g.cyl(r(t1), r(t0), hh, 8, { at: [x, py + hh / 2, z], c: mixC(C(0x57495f), C(0x9a88a8), t0) }); py += hh; } } return g.build(); }
  };
  const T = W.types, type = (k, d) => { T[k] = { k, list: [], n: 0, ok: () => 0, sc: [1, 1], cave: 1, ...d }; };
  type('kristall', { geo: GEO.kristall, r: 85, max: 90 }); type('schleier', { geo: GEO.schleier, mat: 'leaf', r: 70, max: 110 });
  type('kelch', { geo: GEO.kelch, mat: 'leaf', r: 60, max: 120 }); type('tropf', { geo: GEO.tropf, r: 85, max: 170 });
  W.nodeGeo.opal = () => { const g = new GB(); g.add(rockGeo(.22, 2, .5, 43, .55), { c: 0x3a3044 }); const cs = [0xff8ad0, 0x8ae0ff, 0xb8ffb0, 0xffd08a]; for (let i = 0; i < 9; i++) { const a = i * 2.4, d = .05 + i * .02; g.ico(.07 + .03 * (i % 3), 1, { at: [Math.cos(a) * d, .14 + (i % 4) * .035, Math.sin(a) * d], c: (x, y, z) => mixC(C(cs[i % 4]), C(cs[(i + 1) % 4]), noise(x * 14, z * 14 + y * 9) * .5 + .5), e: .55 }); } return g; };
  W.nodeGeo.titan = () => { const g = new GB(); g.add(rockGeo(.3, 3, .45, 47, .8), { at: [0, .14, 0], c: (x, y, z) => mixC(C(0x3a3d46), C(0xd4dce8), smooth(.1, .4, noise(x * 11, z * 11 + y * 9))) }); g.add(rockGeo(.15, 2, .5, 49), { at: [-.25, .08, .12], c: 0xb8c2d0 }); return g; };

  K.scatter = () => {
    // Über der Öffnung steht nichts mehr
    const gap = o => Math.hypot(o.x - SX, o.z - SZ) > 9.5; for (const k in T) T[k].list = T[k].list.filter(o => gap(o)); W.solids = W.solids.filter(gap); for (const n of W.nodes) if (!gap(n)) n.gone = true;
    const white = [1, 1, 1], up = V(0, 1, 0), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), n = V();
    const place = (k, x, y, z, s, c, flip, lean = .5) => { grad(x, y, z, n); if (flip) n.negate(); n.lerp(up, 1 - lean).normalize(); q.setFromUnitVectors(up, n); q.multiply(q2.setFromAxisAngle(up, Q() * 6.28)); const m = new THREE.Matrix4().compose(V(x, y, z), q, V(s, flip && k !== 'schleier' ? -s : s, s)), o = { x, y, z, s, m, c: c || white, hide: false, cv: 1 }; if (k) T[k].list.push(o); return o; };
    const spot = (h, dir = -1, edge = .92) => { for (let i = 0; i < 40; i++) { const a = Q() * 6.28, r = Math.sqrt(Q()) * edge, x = h.x + Math.cos(a) * r * h.r[0], z = h.z + Math.sin(a) * r * h.r[2], y = probe(x, h.y, z, dir); if (y !== null) return [x, y, z]; } return [h.x, probe(h.x, h.y, h.z, dir) || h.y, h.z]; };
    HALLS.forEach((h, i) => {
      for (let j = 0; j < h.n; j++) { const [x, y, z] = spot(h, j % 4 === 3 ? 1 : -1), s = qq(.8, 2.6), ce = j % 4 === 3, k = qq(.75, 1.15), o = place('kristall', x, y, z, s, h.c.map(v => (v * .8 + .1) * k), ce, .75); K.lights.push({ x: x + n.x * s, y: y + (ce ? -1 : 1) * s * 1.1, z: z + n.z * s, r: 11 + s * 6, c: h.c.map(v => v * (.5 + s * .3)) }); if (!ce && s > 1.2) W.solids.push({ x: o.x, y: o.y + s * .5, z: o.z, r: s * .55 }); }
      for (let j = 0; j < 22; j++) { const [x, y, z] = spot(h, 1, .85); place('schleier', x, y + .1, z, qq(.7, 1.6), [1, 1, 1], false, 0); }
      for (let j = 0; j < 26; j++) place('kelch', ...spot(h), qq(.7, 1.7), [1, 1, 1], false, .7);
      for (let j = 0; j < 17; j++) place('tropf', ...spot(h, 1), qq(.6, 2), white, true, .15); for (let j = 0; j < 13; j++) { const [x, y, z] = spot(h), s = qq(.5, 1.5); place('tropf', x, y, z, s, white, false, .2); if (s > .9) W.solids.push({ x, y: y + s, z, r: s * .5 }); }
      const node = (k, c) => { for (let j = 0; j < c; j++) { const [x, y, z] = spot(h, -1, .85); W.nodes.push({ k, x, y, z, s: qq(.95, 1.4), a: 0, cv: 1, id: W.nodes.length }); } };
      node('titan', [8, 9, 9, 10][i]); node('opal', [2, 9, 5, 9][i]); if (i === 2) node('schrott', 9);
      if (i) { const [x, y, z] = spot(h, -1, .6); W.air.push(place('blasen', x, y, z, 1.5, white, false, .3)); }
    });
    for (const o of W.nodes) if (o.cv) { grad(o.x, o.y, o.z, n); n.lerp(up, .3).normalize(); q.setFromUnitVectors(up, n); q.multiply(q2.setFromAxisAngle(up, Q() * 6.28)); o.m = new THREE.Matrix4().compose(V(o.x, o.y - .04, o.z), q, V(o.s, o.s, o.s)); }
    const w = HALLS[2]; W.landmarks.grotte = { x: SX, z: SZ, r: 12, y: W.height(SX, SZ) }; W.landmarks.meridian = { x: w.x + 5, z: w.z + 3, r: 9, y: 0 };
  };

  /* ---------- Netz: Naive Surface Nets über dem Hohlraumfeld ---------- */
  K.mesh = scene => {
    const st = 2, x0 = 46, y0 = -262, z0 = -380, nx = 80, ny = 48, nz = 60, id = (i, j, k) => i + nx * (j + ny * k), F = new Float32Array(nx * ny * nz);
    const rim = (x, z) => Math.hypot(x - SX, z - SZ), field = (x, y, z) => { const d = dist(x, y, z); return y > -200 && rim(x, z) < RIM + 3 ? smax(d, (y - W.height(x, z) + .1) * .8, 2.5) : d; };
    // Würfel zu 4³ Punkten, die weit genug von jeder Wand liegen, brauchen nur eine Messung
    for (let k = 0; k < nz; k += 4) for (let j = 0; j < ny; j += 4) for (let i = 0; i < nx; i += 4) { const cx = x0 + (i + 1.5) * st, cy = y0 + (j + 1.5) * st, cz = z0 + (k + 1.5) * st, c = dist(cx, cy, cz), far = Math.abs(c) > 7.8 && !(cy > -206 && rim(cx, cz) < RIM + 10); for (let q = k; q < k + 4 && q < nz; q++) for (let r = j; r < j + 4 && r < ny; r++) for (let p = i; p < i + 4 && p < nx; p++) F[id(p, r, q)] = far ? c : field(x0 + p * st, y0 + r * st, z0 + q * st); }
    const P = [], N = [], CO = [], AX = [], BA = [], idx = [], at = new Int32Array(nx * ny * nz).fill(-1), n = V(), a = C(0x4a4056), b = C(0x7a6a80), c = C(0x2c2636), e = .6;
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      let m = 0; const f = [0, 1, 2, 3, 4, 5, 6, 7].map(q => { const v = F[id(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]; if (v > 0) m |= 1 << q; return v; }); if (!m || m === 255) continue;
      let sx = 0, sy = 0, sz = 0, cn = 0; for (let q = 0; q < 8; q++) for (const d of [1, 2, 4]) if (!(q & d) && (f[q] > 0) !== (f[q | d] > 0)) { const t = f[q] / (f[q] - f[q | d]); sx += (q & 1) + (d === 1 ? t : 0); sy += (q >> 1 & 1) + (d === 2 ? t : 0); sz += (q >> 2) + (d === 4 ? t : 0); cn++; }
      const x = x0 + (i + sx / cn) * st, y = y0 + (j + sy / cn) * st, z = z0 + (k + sz / cn) * st; if (y > -200 && rim(x, z) > RIM && dist(x, y, z) < -3) continue;
      { const f0 = field(x, y, z); n.set(field(x + e, y, z) - f0, field(x, y + e, z) - f0, field(x, y, z + e) - f0).normalize(); }
      at[id(i, j, k)] = P.length / 3; P.push(x, y, z); N.push(n.x, n.y, n.z); const u = noise(x * .13 + y * .1, z * .13 - y * .1) * .5 + .5, col = mixC(mixC(c, a, u), b, smooth(.5, .95, n.y) * .7); CO.push(...col); AX.push(smooth(.35, .7, u) * smooth(-190, -206, y), 1);
      const L = [0, 0, 0]; for (const l of K.lights) { const dx = l.x - x, dy = l.y - y, dz = l.z - z, d = Math.hypot(dx, dy, dz) || 1; if (d > l.r) continue; const w = Math.pow(1 - d / l.r, 2) * (.35 + .65 * Math.max(0, (dx * n.x + dy * n.y + dz * n.z) / d)) * 1.5; for (let q = 0; q < 3; q++) L[q] += l.c[q] * w; } BA.push(...L);
    }
    const quad = (p, q, r, s, flip) => { if (p < 0 || q < 0 || r < 0 || s < 0) return; flip ? idx.push(p, r, q, p, s, r) : idx.push(p, q, r, p, r, s); };
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const f = F[id(i, j, k)] > 0; if (f !== F[id(i + 1, j, k)] > 0) quad(at[id(i, j - 1, k - 1)], at[id(i, j, k - 1)], at[id(i, j, k)], at[id(i, j - 1, k)], f);
      if (f !== F[id(i, j + 1, k)] > 0) quad(at[id(i - 1, j, k - 1)], at[id(i - 1, j, k)], at[id(i, j, k)], at[id(i, j, k - 1)], f); if (f !== F[id(i, j, k + 1)] > 0) quad(at[id(i - 1, j - 1, k)], at[id(i, j - 1, k)], at[id(i, j, k)], at[id(i - 1, j, k)], f);
    }
    const g = new THREE.BufferGeometry(); [['position', P], ['normal', N], ['color', CO], ['bake', BA]].forEach(([k, v]) => g.setAttribute(k, new THREE.Float32BufferAttribute(v, 3))); g.setAttribute('aux', new THREE.Float32BufferAttribute(AX, 2)); g.setIndex(idx); g.computeBoundingSphere();
    K.m = new THREE.Mesh(g, TS.mat({ TERRAIN: 1, CAVE: 1 })); K.m.matrixAutoUpdate = false; scene.add(K.m);
    // Boden über dem Schacht öffnen
    for (const t of W.ground.children) { const p = t.geometry.attributes.position, s = t.geometry.index, bs = t.geometry.boundingSphere; if (Math.hypot(bs.center.x - SX, bs.center.z - SZ) > bs.radius + 20) continue; const o = [], open = i => rim(p.getX(i), p.getZ(i)) < RIM && dist(p.getX(i), p.getY(i), p.getZ(i)) > -.6; for (let i = 0; i < s.count; i += 3) { const v = [s.getX(i), s.getX(i + 1), s.getX(i + 2)]; if (!v.some(open)) o.push(...v); } t.geometry.setIndex(o); }
    // Forschungsboot „Meridian“, halb unter Kristall begraben
    { const g2 = new GB(), pa = (x, y, z) => mixC(C(0xd8b23a), C(0x4a4a44), smooth(-.1, .4, noise(x * .9 + 4, z * .9 + y))); g2.add(new THREE.SphereGeometry(1.9, 22, 14), { sc: [1, 1, 2.1], c: pa }); g2.torus(1.92, .12, 8, 30, { at: [0, 0, .6], c: 0x2c3034 }); g2.torus(1.2, .14, 8, 26, { at: [0, .1, -3.3], c: 0x2c3034 }); g2.ball(1.1, 16, { at: [0, .1, -3.1], sc: [1, 1, .7], c: 0x0c1418 }); g2.cyl(.8, .95, 1, 16, { at: [0, 2.1, -.3], c: pa }); g2.box(.18, 2.2, 1.6, { at: [0, .6, 4.3], rot: [.2, 0, .1], c: pa }); g2.box(3.6, .16, 1.1, { at: [0, .1, 4], rot: [0, .1, .06], c: pa }); [-1, 1].forEach(s => { g2.cyl(.34, .34, 5.4, 12, { at: [s * 1.6, -1.4, .2], rot: [PI / 2, 0, 0], c: 0x5a5048 }); g2.ball(.24, 10, { at: [s * 1.1, 1.2, -2.9], c: 0x3a4044 }); }); for (let i = 0; i < 7; i++) { const a = i * 1.1; spike(g2, [Math.cos(a) * 1.5, -.6 + (i % 3) * .5, 1.5 + Math.sin(a) * 1.6], qq(.8, 1.9), .2, [Math.sin(a) * .9, 0, -Math.cos(a) * .9], 0xff9a4a, 0xffe0b0, .5); }
      const l = W.landmarks.meridian, m = new THREE.Mesh(g2.build(), TS.mat({}, { side: THREE.DoubleSide, gloss: .3 })); l.y = (probe(l.x, -228, l.z, -1) || -240) + 1.5; m.position.set(l.x, l.y, l.z); m.rotation.set(.1, 2.3, .28); m.updateMatrix(); scene.add(m); K.hedda = m; for (let i = -1; i < 2; i++) W.solids.push({ x: l.x + Math.sin(2.3) * i * 2.2, y: l.y, z: l.z + Math.cos(2.3) * i * 2.2, r: 2 }); }
  };
  // Zufälliger freier Punkt in einer Halle, mindestens m Meter von der Wand
  K.point = (h, m = 3, out = V()) => { for (let i = 0; i < 30; i++) { const u = Math.random() * 6.28, r = Math.sqrt(Math.random()) * .8; out.set(h.x + Math.cos(u) * r * h.r[0], h.y + (Math.random() - .5) * 1.3 * h.r[1], h.z + Math.sin(u) * r * h.r[2]); if (dist(out.x, out.y, out.z) > m) return out; } return out.set(h.x, h.y, h.z); };
  K.floor = (x, y, z) => probe(x, y, z, -1); K.grad = (p, o) => grad(p.x, p.y, p.z, o);
}
