// world.js – Gelände, Bewuchs, Rohstoffe und Landmarken
'use strict';
{
  const { clamp, lerp, smooth, rng, noise, fbm, C, mixC, V, GB, warp, rockGeo } = TS;
  const W = TS.world = { size: 640, n: 256, x0: -320, z0: -470, step: 2.5 };
  const PROFILE = [[170, 5], [120, 9], [60, 12], [0, 13], [-70, 15.5], [-100, 23], [-160, 32], [-220, 43], [-240, 51], [-262, 92], [-290, 110], [-318, 150], [-350, 182], [-385, 180], [-415, 120], [-445, 48], [-480, 20]];
  const prof = z => {
    for (let i = 1; i < PROFILE.length; i++) if (z >= PROFILE[i][0]) { const a = PROFILE[i], b = PROFILE[i - 1], t = (z - a[0]) / (b[0] - a[0]); return lerp(a[1], b[1], t * t * (3 - 2 * t) * .6 + t * .4); }
    return 20;
  };
  // Rohe Geländeform; negatives y = Tiefe
  const rawH = (x, z) => {
    const near = Math.hypot(x, z), calm = smooth(14, 60, near);
    const s = z + fbm(x * .009, z * .009, 3) * 46 * calm;
    let d = prof(s);
    const reef = 1 - smooth(16, 24, d), kelp = smooth(17, 24, d) * (1 - smooth(50, 62, d)), deep = smooth(50, 80, d);
    let h = -d;
    h += reef * (Math.max(0, noise(x * .035 + 9, z * .035)) * 6.5 + noise(x * .09, z * .09) * 1.1) * calm;
    h += kelp * (noise(x * .024, z * .024 + 5) * 6 + noise(x * .07, z * .07) * 1.6);
    h += deep * (noise(x * .02 + 3, z * .02) * 11 + Math.abs(noise(x * .055, z * .055)) * 9 + noise(x * .13, z * .13) * 1.6);
    h += noise(x * .23, z * .23) * .22;
    // Vorposten-Sims
    const ol = smooth(34, 14, Math.hypot(x - 96, z + 296)); if (ol > 0) h = lerp(h, -112, ol);
    // seitliche Riffwände
    const wall = Math.max(smooth(262, 312, Math.abs(x)), smooth(140, 168, z)); h = lerp(h, Math.min(-3, h * .22), wall);
    return Math.min(h, -2.2);
  };
  const N = W.n, H = new Float32Array((N + 1) * (N + 1));
  W.build = () => { for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) H[j * (N + 1) + i] = rawH(W.x0 + i * W.step, W.z0 + j * W.step); };
  // Höhe exakt auf den Dreiecken des Netzes
  const height = W.height = (x, z) => {
    const u = clamp((x - W.x0) / W.step, 0, N - .001), v = clamp((z - W.z0) / W.step, 0, N - .001), i = u | 0, j = v | 0, f = u - i, g = v - j, o = j * (N + 1) + i;
    const a = H[o], b = H[o + 1], c = H[o + N + 1], d = H[o + N + 2];
    return f + g < 1 ? a + (b - a) * f + (c - a) * g : d + (c - d) * (1 - f) + (b - d) * (1 - g);
  };
  const slope = W.slope = (x, z) => Math.hypot(height(x + 1.5, z) - height(x - 1.5, z), height(x, z + 1.5) - height(x, z - 1.5)) / 3;
  // Zonengewichte nach Geländetiefe: [Riff, Tangwald, Graben]
  W.zones = (x, z, out = [0, 0, 0]) => { const d = -height(x, z), a = 1 - smooth(16, 24, d), c = smooth(52, 74, d); out[0] = a; out[2] = c; out[1] = Math.max(0, 1 - a - c); return out; };
  W.zoneId = (x, z) => { const w = W.zones(x, z); return w[0] > .5 ? 0 : w[2] > .5 ? 2 : 1; };

  W.terrain = scene => {
    const mat = TS.mat({ TERRAIN: 1 }), P = 32, group = new THREE.Group();
    const sand = C(0xc9ae78), sand2 = C(0xa08a5c), reefR = C(0x8d7568), reefP = C(0xa0667a), moss = C(0x55673a), mud = C(0x6e6a45), kr = C(0x4c4a3a), bas = C(0x3a4148), bas2 = C(0x23282f), silt = C(0x59605f);
    for (let cj = 0; cj < N; cj += P) for (let ci = 0; ci < N; ci += P) {
      const g = new THREE.BufferGeometry(), M = P + 1, p = [], n = [], c = [], a = [], idx = [];
      for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
        const x = W.x0 + (ci + i) * W.step, z = W.z0 + (cj + j) * W.step, y = height(x, z), e = 1.6;
        const nx = height(x - e, z) - height(x + e, z), nz = height(x, z - e) - height(x, z + e), l = Math.hypot(nx, 2 * e, nz);
        p.push(x, y, z); n.push(nx / l, 2 * e / l, nz / l);
        const w = W.zones(x, z), st = 1 - 2 * e / l, q = noise(x * .06, z * .06) * .5 + .5, rk = smooth(.08, .26, st + (q - .5) * .12);
        const col0 = mixC(mixC(sand, sand2, q), mixC(reefR, reefP, smooth(.4, .8, noise(x * .03, z * .03 + 40) * .5 + .5)), rk);
        const col1 = mixC(mixC(mud, moss, smooth(.35, .7, q)), kr, rk), col2 = mixC(mixC(silt, bas, q), bas2, rk);
        c.push(...[0, 1, 2].map(k => col0[k] * w[0] + col1[k] * w[1] + col2[k] * w[2]));
        a.push(smooth(60, 95, -y) * smooth(.3, .6, noise(x * .02, z * .02 + 77) * .5 + .5) * 1.2, clamp(rk + w[2] * .7));
      }
      for (let j = 0; j < P; j++) for (let i = 0; i < P; i++) { const o = j * M + i; idx.push(o, o + M, o + 1, o + 1, o + M, o + M + 1); }
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('aux', new THREE.Float32BufferAttribute(a, 2)); g.setIndex(idx); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; group.add(m);
    }
    scene.add(group); W.ground = group;
  };

  /* ================= Pflanzen, Korallen, Steine ================= */
  const R = rng(5), rr = (a, b) => a + R() * (b - a);
  const white = [1, 1, 1];
  // Verzweigte Röhren (Astkoralle)
  const branches = (gb, p, dir, len, r, depth, col, tip) => {
    const q = [p[0] + dir[0] * len, p[1] + dir[1] * len, p[2] + dir[2] * len];
    gb.tube([p, [(p[0] + q[0]) / 2 + rr(-.05, .05), (p[1] + q[1]) / 2, (p[2] + q[2]) / 2 + rr(-.05, .05)], q], r, 1, 5, { c: depth ? col : (x, y, z) => mixC(col, tip, clamp((y - p[1]) / Math.max(.05, q[1] - p[1]))) });
    if (!depth) { gb.add(new THREE.OctahedronGeometry(r * 1.05), { at: q, c: tip }); return; }
    const k = 2 + (R() * 1.6 | 0);
    for (let i = 0; i < k; i++) { const a = R() * 6.28, t = rr(.35, .75), d = V(dir[0] + Math.cos(a) * t, dir[1] * .9 + .25, dir[2] + Math.sin(a) * t).normalize(); branches(gb, q, [d.x, d.y, d.z], len * rr(.7, .9), r * .72, depth - 1, col, tip); }
  };
  // Blattstreifen: dreht, biegt, schwingt
  const blade = (gb, at, h, w, ang, lean, seg, col, tip, sway, curl = 0) => {
    let px = at[0], py = at[1], pz = at[2], tilt = 0; const cx = Math.cos(ang), cz = Math.sin(ang), sx = -cz, sz = cx, pts = [];
    for (let i = 0; i <= seg; i++) { const t = i / seg, ww = w * (t < .15 ? .5 + t * 3.3 : 1 - Math.pow((t - .15) / .85, 2.2) * .95); pts.push([px, py, pz, ww, t]); tilt = lean + curl * t; px += cx * Math.sin(tilt) * h / seg; pz += cz * Math.sin(tilt) * h / seg; py += Math.cos(tilt) * h / seg; }
    for (let i = 0; i < seg; i++) {
      const a = pts[i], b = pts[i + 1], q = (o, s) => [o[0] + sx * o[3] * s, o[1], o[2] + sz * o[3] * s];
      gb.quad(q(a, -1), q(a, 1), q(b, 1), q(b, -1), { c: (x, y) => mixC(col, tip, clamp((y - at[1]) / h)), s: (x, y) => sway * Math.pow(clamp((y - at[1]) / h), 1.5) });
    }
  };
  const G = {
    ast() { const g = new GB(), c = C(0xb8a08c); for (let i = 0; i < 4; i++) { const a = i / 4 * 6.28 + R(); branches(g, [Math.cos(a) * .12, 0, Math.sin(a) * .12], [Math.cos(a) * .45, .9, Math.sin(a) * .45], rr(.38, .5), .085, 2, c, [1.25, 1.2, 1.15]); } return g.build(); },
    hirn() { const g = new GB(); g.add(rockGeo(.8, 3, .1, 3, .72), { at: [0, .2, 0], c: (x, y, z) => { const v = .5 + .5 * Math.sin(noise(x * 2.6, z * 2.6 + y) * 16); return [.35 + .6 * v, .35 + .6 * v, .35 + .55 * v]; } }); return g.build(); },
    tisch() { const g = new GB(); g.cyl(.12, .3, .9, 8, { at: [0, .4, 0], c: 0x9a8878 });[[0, .88, 0, 1.25], [.35, .6, .3, .75], [-.4, 1.12, -.2, .7]].forEach(([x, y, z, r]) => g.add(warp(new THREE.CylinderGeometry(r, r * .55, .13, 18, 1), v => { const l = Math.hypot(v.x, v.z), a = Math.atan2(v.z, v.x), k = 1 + .09 * Math.sin(a * 7) + .05 * Math.sin(a * 13); v.x *= k; v.z *= k; v.y += l * l * .13; }), { at: [x, y, z], c: (px, py, pz, lx, ly, lz) => { const k = Math.hypot(lx, lz) / r; return [lerp(.5, 1.15, k * k), lerp(.5, 1.1, k * k), lerp(.5, 1, k * k)]; } })); return g.build(); },
    faecher() { const g = new GB(), rec = (x, y, a, l, w, d) => { const nx = x + Math.sin(a) * l, ny = y + Math.cos(a) * l, k = [Math.cos(a) * w, -Math.sin(a) * w]; g.quad([x - k[0], y - k[1], 0], [x + k[0], y + k[1], 0], [nx + k[0] * .7, ny + k[1] * .7, 0], [nx - k[0] * .7, ny - k[1] * .7, 0], { c: (px, py) => [lerp(.55, 1.15, py / 1.8), lerp(.55, 1.05, py / 1.8), lerp(.6, 1.1, py / 1.8)], s: (px, py) => py * .035, n: [[-.4, 0, 1], [.4, 0, 1], [.4, 0, 1], [-.4, 0, 1]] }); if (d) for (let i = -1; i < 2; i++) if (i || d % 2) rec(nx, ny, a + i * rr(.35, .55), l * rr(.72, .88), w * .72, d - 1); }; for (let i = -1; i < 2; i++) rec(0, 0, i * .5, .46, .055, 4); return g.build(); },
    schwamm() { const g = new GB(); for (let i = 0; i < 5; i++) { const a = i * 1.3, d = i ? rr(.18, .4) : 0, h = rr(.6, 1.4), r = rr(.1, .17), x = Math.cos(a) * d, z = Math.sin(a) * d; g.add(new THREE.LatheGeometry([[r * .7, 0], [r, h * .5], [r * 1.25, h], [r * 1.05, h + .03], [r * .75, h * .93], [r * .5, h * .6]].map(p => new THREE.Vector2(...p)), 8), { at: [x, 0, z], rot: [Math.sin(a) * .22, 0, -Math.cos(a) * .22], c: (px, py, pz, lx, ly, lz) => { const k = Math.hypot(lx, lz) < r * .8 && ly > h * .3 ? .25 : lerp(.5, 1.1, ly / h); return [k, k, k]; } }); } return g.build(); },
    anemone() { const g = new GB(); g.ball(.24, 10, { at: [0, .06, 0], sc: [1, .7, 1], c: 0x9a7f8d }); for (let i = 0; i < 34; i++) { const a = i * 2.4, k = Math.sqrt(i / 34), l = rr(.3, .48); blade(g, [Math.cos(a) * k * .2, .18, Math.sin(a) * k * .2], l, .026, a, k * .9, 3, [.55, .5, .5], [1.35, 1.25, 1.2], .13, .4); } return g.build(); },
    gras() { const g = new GB(); for (let i = 0; i < 11; i++) blade(g, [rr(-.3, .3), -.05, rr(-.3, .3)], rr(.45, 1.05), .022, R() * 6.28, rr(0, .25), 3, C(0x35682f), C(0x9bbf4c), .2, .3); return g.build(); },
    kelp() {
      const g = new GB(), h = 10, a = C(0x4d4a14), b = C(0xb9a42c), S = t => .75 * Math.pow(t, 1.35);
      for (let s = 0; s < 2; s++) {
        const ox = s ? .5 : 0, oz = s ? .3 : 0, hh = s ? 7.4 : h, st = (x, y) => S(y / h) * 1.1;
        for (let i = 0; i < 10; i++) { const y0 = i / 10 * hh, y1 = (i + 1) / 10 * hh, w = .035;[[w, 0], [0, w]].forEach(([dx, dz]) => g.quad([ox - dx, y0, oz - dz], [ox + dx, y0, oz + dz], [ox + dx, y1, oz + dz], [ox - dx, y1, oz - dz], { c: a, s: st })); }
        for (let i = 0; i < (s ? 20 : 28); i++) {
          const y = .7 + i / (s ? 20 : 28) * (hh - .5), an = i * 2.399, L = rr(.75, 1.25) * (1 - .35 * y / hh), w = rr(.07, .115), cx = Math.cos(an), cz = Math.sin(an), sx = -cz, sz = cx, pts = [];
          for (let k = 0; k <= 4; k++) { const t = k / 4, r = .05 + L * t; pts.push([ox + cx * r, y + .42 * Math.sin(t * 2.4) - t * t * .75, oz + cz * r, w * Math.pow(Math.sin(Math.min(1, t * .93 + .07) * Math.PI), .6) + .004, .42 * 2.4 * Math.cos(t * 2.4) - 1.5 * t]); }
          for (let k = 0; k < 4; k++) { const p = pts[k], q = pts[k + 1], e = (o, d) => [o[0] + sx * o[3] * d, o[1] + Math.abs(d) * o[3] * .22, o[2] + sz * o[3] * d], nn = (o, d) => [-cx * o[4] / L + sx * d * .35, 1, -cz * o[4] / L + sz * d * .35]; g.quad(e(p, -1), e(p, 1), e(q, 1), e(q, -1), { n: [nn(p, -1), nn(p, 1), nn(q, 1), nn(q, -1)], c: mixC(b, C(0x83962c), (i % 3) / 2 * .85), s: (x, yy) => S(clamp(yy / h)) * 1.1 }); }
          g.add(new THREE.OctahedronGeometry(.06), { at: [ox + cx * .09, y + .03, oz + cz * .09], c: b, s: (x, yy) => S(clamp(yy / h)) * 1.1 });
        }
      }
      return g.build();
    },
    rotalge() { const g = new GB(); for (let i = 0; i < 9; i++) blade(g, [rr(-.12, .12), -.05, rr(-.12, .12)], rr(.6, 1.2), rr(.09, .16), i * .7, rr(.15, .5), 4, C(0x54161f), C(0xb8424a), .22, .7); return g.build(); },
    farn() { const g = new GB(); for (let i = 0; i < 7; i++) { const an = i * .9, L = rr(.7, 1.2), cx = Math.cos(an), cz = Math.sin(an); for (let k = 0; k < 8; k++) { const t = k / 8, r = L * t * .8, y = Math.sin(t * 1.9) * L * .8, w = (1 - t) * .22 + .03, sx = -cz, sz = cx;[-1, 1].forEach(s => g.quad([cx * r, y, cz * r], [cx * (r + .05), y + .01, cz * (r + .05)], [cx * (r + .1) + sx * w * s, y + .05, cz * (r + .1) + sz * w * s], [cx * (r + .05) + sx * w * s, y + .05, cz * (r + .05) + sz * w * s], { c: 0x3a6a58, s: .02 + t * .1 })); } } return g.build(); },
    stein() { const g = new GB(); g.add(rockGeo(1, 4, .5, 11, .8), { c: (x, y) => { const k = .62 + .3 * clamp(y + .3); return [k, k, k]; } }); return g.build(); },
    stein2() { const g = new GB(); g.add(rockGeo(1, 4, .55, 31, 1.15), { c: (x, y) => { const k = .55 + .35 * clamp(y * .7 + .3); return [k, k, k]; } }); g.add(rockGeo(.55, 1, .5, 8), { at: [.85, -.3, .35], c: [.6, .6, .6] }); return g.build(); },
    basalt() { const g = new GB(); for (let i = 0; i < 9; i++) { const a = i * 2.4, d = Math.sqrt(i) * .42, h = rr(1.2, 4.2) * (1.1 - d * .4); g.cyl(.3, .34, h, 6, { at: [Math.cos(a) * d, h / 2 - .4, Math.sin(a) * d], rot: [rr(-.07, .07), i, rr(-.07, .07)], c: [.5, .52, .56] }); } return g.build(); },
    // Leuchtpflanzen des Grabens
    feder() { const g = new GB(), cy = C(0x35d6e6); g.tube([[0, 0, 0], [.03, .7, 0], [0, 1.5, .05]], .035, 5, 5, { c: 0x4a5a66, s: (x, y) => y * .07 }); for (let i = 0; i < 14; i++) { const y = .45 + i * .078, w = .36 * Math.sin((i + 1.5) / 16 * 3.14);[-1, 1].forEach(s => g.quad([0, y, 0], [0, y + .03, 0], [w * s, y + .22, .03], [w * s, y + .17, .03], { c: cy, e: x => .12 + Math.abs(x) * 2.6, s: (x, yy) => yy * .07 })); } return g.build(); },
    roehren() { const g = new GB(); for (let i = 0; i < 15; i++) { const a = i * 2.4, d = Math.sqrt(i) * .15, h = rr(.5, 1.5), x = Math.cos(a) * d, z = Math.sin(a) * d, x2 = x * 1.7, z2 = z * 1.7; g.tube([[x, -.1, z], [x * 1.2, h * .5, z * 1.2], [x2, h, z2]], .035, 3, 4, { c: 0xd8d0c0, s: (q, y) => y * .02 }); for (let k = 0; k < 5; k++) blade(g, [x2, h, z2], .2, .03, k * 1.26, .5, 2, C(0xc92b10), C(0xff5a20), .05, .3); } const gg = g.build(), A = gg.attributes.aux, Q = gg.attributes.color; for (let i = 0; i < A.count; i++) if (Q.getX(i) > Q.getY(i) * 3) A.setX(i, .5); return gg; },
    pilz() { const g = new GB(); for (let i = 0; i < 6; i++) { const a = i * 1.9, d = i ? rr(.15, .42) : 0, h = rr(.25, .8), r = rr(.12, .24), x = Math.cos(a) * d, z = Math.sin(a) * d; g.tube([[x * .7, -.05, z * .7], [x, h * .6, z], [x, h, z]], .03, 3, 5, { c: 0x37505c, s: .01 }); g.add(new THREE.SphereGeometry(r, 9, 4, 0, 6.2832, 0, 1.6), { at: [x, h - .03, z], sc: [1, .7, 1], c: 0x7a5cf0, e: (px, py, pz, lx, ly, lz) => .03 + Math.pow(Math.hypot(lx, lz) / r, 4) * .9, s: .01 }); } return g.build(); },
    blasen() { const g = new GB(); g.add(rockGeo(.42, 3, .35, 5, .7), { c: 0x9c8f86 }); for (let i = 0; i < 9; i++) { const a = i * 2.4, d = Math.sqrt(i / 9) * .34, r = rr(.1, .2), y = .36 - d * .4; g.ball(r, 10, { at: [Math.cos(a) * d, y, Math.sin(a) * d], c: (x, yy, z, lx, ly) => mixC(C(0xe0f4f2), C(0x6fd8e0), clamp(ly / r * .5 + .5)), e: .1 }); } return g.build(); }
  };
  // Rohstoffknollen und essbare Pflanzen
  const crystal = (g, n, c, e, s = 1, col2) => { for (let i = 0; i < n; i++) { const a = i * 2.4, t = i ? rr(.3, .75) : 0, h = rr(.3, .62) * s * (i ? .75 : 1.2), r = rr(.06, .1) * s; const m = { at: [Math.cos(a) * t * .28, h * .4, Math.sin(a) * t * .28], rot: [Math.sin(a) * t, 0, -Math.cos(a) * t], order: 'XZY', e }; g.cyl(r * .8, r, h, 6, { ...m, c }); const ax = V(0, h / 2 + r * .7, 0).applyEuler(new THREE.Euler(...m.rot, 'XZY')); g.cyl(0, r * .8, r * 1.4, 6, { ...m, at: [m.at[0] + ax.x, m.at[1] + ax.y, m.at[2] + ax.z], c: col2 || c }); } };
  const NODE = {
    erz() { const g = new GB(); g.add(rockGeo(.27, 3, .5, 2, .8), { at: [0, .12, 0], c: (x, y, z) => mixC(C(0x4a3a35), C(0xb4583a), smooth(.0, .5, noise(x * 9, z * 9 + y * 7))) }); g.add(rockGeo(.16, 2, .5, 9), { at: [.25, .07, .1], c: 0x8a4a38 }); return g; },
    quarz() { const g = new GB(); g.add(rockGeo(.2, 2, .4, 4, .5), { c: 0x7d7a78 }); crystal(g, 6, 0xd7eef2, .12, .8, 0xffffff); return g; },
    kalk() { const g = new GB(); for (let i = 0; i < 7; i++) g.tube([[0, 0, 0], [Math.cos(i * .9) * .12, .16, Math.sin(i * .9) * .12], [Math.cos(i * .9) * .27, .24 + (i % 3) * .07, Math.sin(i * .9) * .27]], .045, 4, 6, { c: (x, y) => mixC(C(0xcbb9a2), C(0xfff6e6), clamp(y * 3)) }); return g; },
    faser() { const g = new GB(); for (let i = 0; i < 12; i++) blade(g, [Math.cos(i) * .06, 0, Math.sin(i) * .06], rr(.4, .75), .04, i * .55, rr(.2, .6), 4, C(0x5c5a1c), C(0xd2c050), .08, .7); return g; },
    kupfer() { const g = new GB(); g.add(rockGeo(.28, 3, .55, 17, .85), { at: [0, .13, 0], c: (x, y, z) => mixC(C(0x3c5c52), C(0xe08a4a), smooth(-.05, .35, noise(x * 10, z * 10 - y * 8))) }); g.add(rockGeo(.1, 2, .3, 19), { at: [.24, .1, -.1], c: 0x3fae94 }); return g; },
    harz() { const g = new GB(); g.cyl(.05, .09, .3, 6, { at: [0, .1, 0], c: 0x4d4a14 });[[0, .32, 0, .16], [.12, .2, .06, .1], [-.1, .16, .08, .09]].forEach(([x, y, z, r]) => g.ball(r, 12, { at: [x, y, z], sc: [1, 1.2, 1], c: 0xf0a020, e: .16 })); return g; },
    schrott() { const g = new GB(); g.box(.5, .06, .34, { at: [0, .1, 0], rot: [.2, .3, .12], c: 0x8e9290 }); g.cyl(.07, .07, .5, 10, { at: [.1, .17, .06], rot: [1.3, .2, .5], c: 0x6e4a3a }); g.torus(.13, .035, 6, 14, { at: [-.14, .17, -.05], rot: [1.2, .3, 0], c: 0xc8642c }); return g; },
    lumen() { const g = new GB(); g.add(rockGeo(.2, 2, .5, 23, .5), { c: 0x2a3038 }); crystal(g, 7, 0x35e0d0, .85, .9, 0xa8fff4); return g; },
    obsidian() { const g = new GB(); crystal(g, 6, 0x1b1622, .02, .95, 0x4a3a5c); g.add(rockGeo(.2, 1, .7, 27, .6), { c: 0x120f18 }); return g; },
    schwefel() { const g = new GB(); g.add(rockGeo(.26, 2, .5, 29, .6), { c: 0x4a4434 }); for (let i = 0; i < 12; i++) g.ico(rr(.05, .1), 0, { at: [Math.cos(i * 2.4) * .2 * Math.sqrt(i / 12), .16 + rr(0, .06), Math.sin(i * 2.4) * .2 * Math.sqrt(i / 12)], rot: [i, i * 2, 0], c: 0xf2d23a, e: .1 }); return g; },
    traube() { const g = new GB(); g.tube([[0, 0, 0], [.02, .25, 0], [.1, .45, .03]], .02, 5, 5, { c: 0x4a6a2a }); for (let i = 0; i < 16; i++) { const a = i * 2.4, y = .12 + i * .022; g.ball(.05 - .001 * i, 7, { at: [Math.cos(a) * .08 + y * .12, y, Math.sin(a) * .08], c: 0x8fd23c, e: .06 }); } return g; }
  };
  W.nodeGeo = NODE;

  /* ---------- Streuung ---------- */
  const reefCols = [0xff8a5c, 0xf26d85, 0xc77ae0, 0xffc05a, 0x5cc7c0, 0xe8e0c8, 0xf0588a, 0x8fa8f0].map(C);
  const pick = a => a[R() * a.length | 0];
  const T = W.types = {};
  // def: geo, r=Sichtweite, max=Höchstzahl gleichzeitig, n=Versuche, ok(x,z,d,w)=Wahrscheinlichkeit, sc=[min,max], col()
  const type = (k, d) => { T[k] = { k, list: [], ...d }; };
  // Bewuchs sammelt sich auf gemeinsamen Riffflecken, jede Art mit eigenem Schwerpunkt
  const patch = (x, z) => smooth(-.05, .4, noise(x * .032 + 2, z * .032) + .35 * noise(x * .11, z * .11));
  const clump = (x, z, f, s) => patch(x, z) * (.25 + .75 * smooth(-.1, .45, noise(x * f + s, z * f - s))) + .02;
  type('ast', { geo: G.ast, r: 62, max: 420, n: 9000, sc: [.7, 1.9], col: () => pick(reefCols), ok: (x, z, d, w) => w[0] * clump(x, z, .045, 3) });
  type('hirn', { geo: G.hirn, r: 80, max: 260, n: 6500, sc: [.6, 2.4], col: () => pick([0xd8c46a, 0x9fc07a, 0xd8956a, 0xa8b89a].map(C)), ok: (x, z, d, w) => w[0] * clump(x, z, .04, 8), solid: .75 });
  type('tisch', { geo: G.tisch, r: 80, max: 200, n: 5200, sc: [.7, 2.2], col: () => pick([0xc79a6a, 0x7fb0c8, 0xd87f9a, 0xb8b070].map(C)), ok: (x, z, d, w) => w[0] * clump(x, z, .05, 15) });
  type('faecher', { geo: G.faecher, mat: 'leaf', r: 70, max: 260, n: 9500, sc: [.7, 1.9], col: () => pick([0xd83a78, 0xf28a2a, 0x8a4ad8, 0xe8c040].map(C)), ok: (x, z, d, w) => (w[0] * .8 + w[1] * .12) * clump(x, z, .05, 21) });
  type('schwamm', { geo: G.schwamm, r: 65, max: 220, n: 6500, sc: [.6, 1.5], col: () => pick([0xf2a03a, 0x9a5ad0, 0xe0d050, 0x58b8c8].map(C)), ok: (x, z, d, w) => (w[0] + w[1] * .35) * clump(x, z, .055, 27) });
  type('anemone', { geo: G.anemone, mat: 'leaf', r: 42, max: 160, n: 6500, sc: [.7, 1.5], col: () => pick([0xf0a0c0, 0xa8e0a0, 0xf0d8a0, 0xc0a0f0].map(C)), ok: (x, z, d, w) => w[0] * clump(x, z, .06, 33) });
  type('gras', { geo: G.gras, mat: 'leaf', r: 46, max: 900, n: 22000, sc: [.7, 1.6], ok: (x, z, d, w) => (w[0] * .7 + w[1]) * clump(x, z, .03, 41) });
  type('kelp', { geo: G.kelp, mat: 'leaf', r: 92, max: 420, n: 7600, sc: [1.3, 2.6], ok: (x, z, d, w) => w[1] * (.12 + .88 * smooth(-.12, .3, noise(x * .022 + 6, z * .022))) * smooth(20, 25, d), fit: (d, s) => Math.min(s, (d - 1.5) / 10) });
  type('rotalge', { geo: G.rotalge, mat: 'leaf', r: 46, max: 380, n: 8000, sc: [.7, 1.7], ok: (x, z, d, w) => (w[1] + w[0] * .12) * clump(x, z, .05, 52) });
  type('farn', { geo: G.farn, mat: 'leaf', r: 46, max: 300, n: 6500, sc: [.7, 1.6], ok: (x, z, d, w) => w[1] * clump(x, z, .045, 60) });
  type('stein', { geo: G.stein, r: 95, max: 260, n: 1000, sc: [.4, 2.8], col: (w) => w[0] > .5 ? C(0xb09a88) : w[1] > .5 ? C(0x7a7a5c) : C(0x4a5058), ok: () => .5, solid: .85 });
  type('stein2', { geo: G.stein2, r: 100, max: 160, n: 520, sc: [1, 4.6], col: (w) => w[0] > .5 ? C(0xa08a80) : w[1] > .5 ? C(0x6c6e50) : C(0x3c444e), ok: () => .5, solid: .9 });
  type('basalt', { geo: G.basalt, r: 100, max: 220, n: 2600, sc: [.7, 2.3], col: () => C(0x555d68), ok: (x, z, d, w) => w[2] * clump(x, z, .035, 71), solid: .75 });
  type('feder', { geo: G.feder, mat: 'leaf', r: 75, max: 300, n: 8000, sc: [.8, 2], ok: (x, z, d, w) => w[2] * clump(x, z, .05, 80) });
  type('pilz', { geo: G.pilz, mat: 'leaf', r: 75, max: 260, n: 7000, sc: [.8, 2.2], ok: (x, z, d, w) => w[2] * clump(x, z, .05, 90) });
  type('roehren', { geo: G.roehren, mat: 'leaf', r: 70, max: 160, n: 0, sc: [.8, 1.6], ok: () => 1 });
  type('blasen', { geo: G.blasen, r: 80, max: 60, n: 0, sc: [1, 1.7], ok: () => 1 });

  const LM = W.landmarks = {
    wrack: { x: -88, z: -178, r: 17 }, gerippe: { x: 24, z: -232, r: 20 }, schlot: { x: -52, z: -322, r: 16 }, vorposten: { x: 96, z: -296, r: 16 }
  };
  const clearOf = (x, z, m = 0) => Math.hypot(x, z) > 11 + m && Object.values(LM).every(l => Math.hypot(x - l.x, z - l.z) > l.r * .55 + m);
  const put = (t, x, z, s, sink = .08) => {
    const y = height(x, z) - sink * s, w = W.zones(x, z), o = { x, y, z, s, m: new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rr(-.12, .12), R() * 6.28, rr(-.12, .12))), V(s, s * rr(.85, 1.15), s)), c: t.col ? t.col(w) : white, hide: false };
    t.list.push(o); return o;
  };
  W.solids = [];
  W.scatter = () => {
    for (const k in T) {
      const t = T[k];
      for (let i = 0; i < t.n; i++) {
        const x = rr(-300, 300), z = rr(-450, 150), d = -height(x, z), w = W.zones(x, z);
        if (R() > t.ok(x, z, d, w) || !clearOf(x, z)) continue;
        if (slope(x, z) > (t.solid ? 1.6 : .95)) continue;
        let s = lerp(t.sc[0], t.sc[1], Math.pow(R(), 1.6)); if (t.fit) { s = t.fit(d, s); if (s < .9) continue; }
        if (Math.hypot(x, z) < 30 && t.solid && s > 1.4) continue;
        put(t, x, z, s, t.solid ? .28 : .08); if (t.solid && s > .8) W.solids.push({ x, y: height(x, z), z, r: s * t.solid });
      }
    }
    // Dichte Riffinseln: Fels mit Korallenkranz
    let isl = 0, tries = 0; const first = [[22, -12], [-20, 14], [-24, -22], [12, 26], [34, 8], [-36, 2], [4, -34], [38, -30]];
    while (isl < 135 && tries++ < 4000) {
      const [cx, cz] = isl < first.length ? first[isl] : [rr(-262, 262), rr(-92, 122)];
      if (isl >= first.length && (W.zones(cx, cz)[0] < .7 || Math.hypot(cx, cz) < 26)) continue;
      const R0 = rr(3, 7.5); isl++;
      for (let i = 0; i < 3; i++) { const a = R() * 6.28, d = rr(0, R0 * .4), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, s = rr(.9, 2.1); put(i % 2 ? T.stein : T.stein2, x, z, s, .3); W.solids.push({ x, y: height(x, z), z, r: s * .85 }); }
      for (let i = 0; i < R0 * 5; i++) { const a = R() * 6.28, d = R0 * Math.sqrt(R()), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, u = R(), k = u < .34 ? 'ast' : u < .47 ? 'hirn' : u < .58 ? 'tisch' : u < .74 ? 'faecher' : u < .87 ? 'schwamm' : 'anemone', t = T[k]; if (Math.hypot(x, z) < 10) continue; put(t, x, z, lerp(t.sc[0], t.sc[1] * 1.15, R()) * (1.15 - .4 * d / R0), .05); }
    }
    // Leuchtgärten im Graben
    for (let i = 0; i < 90; i++) { const cx = rr(-262, 262), cz = rr(-405, -262); if (W.zones(cx, cz)[2] < .8) continue; const k = R() < .5 ? 'feder' : 'pilz'; for (let j = 0; j < 16; j++) { const a = R() * 6.28, d = rr(0, 7), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; if (slope(x, z) < 1.3) put(T[R() < .8 ? k : 'pilz'], x, z, rr(.9, 2.4)); } }
    // Blasenkorallen: Luft für unterwegs, in jeder Zone
    W.air = [];
    const spots = [[16, -26], [-38, -40], [62, -20], [-70, 30], [40, 60], [-20, -92], [70, -100], [-120, -110], [10, -140], [-60, -150], [110, -170], [-150, -190], [60, -200], [0, -205], [-100, -225], [130, -225], [20, -268], [-40, -285], [82, -282], [-90, -300], [140, -300], [10, -330], [-150, -330], [70, -350], [-10, -375], [160, -365], [-110, -372]];
    for (const [x, z] of spots) W.air.push(put(T.blasen, x, z, rr(1.2, 1.7)));
    for (let i = 0; i < 70; i++) { const a = R() * 6.28, r = rr(4, 24); put(T.roehren, LM.schlot.x + Math.cos(a) * r, LM.schlot.z + Math.sin(a) * r, rr(.8, 1.7)); }
    // Rohstoffe: [Zone-Gewichte], Anzahl, Mindesttiefe, Höchsttiefe
    W.nodes = [];
    const dist = { erz: [260, 8, 60], quarz: [200, 8, 60], kalk: [130, 6, 24], faser: [230, 8, 55], traube: [110, 7, 40], kupfer: [150, 15, 80], harz: [120, 24, 55], lumen: [130, 70, 190], obsidian: [120, 90, 190], schwefel: [40, 60, 190], schrott: [0, 0, 0] };
    for (const k in dist) {
      const [n, a, b] = dist[k]; let c = 0, guard = 0;
      while (c < n && guard++ < n * 60) { const x = rr(-270, 270), z = rr(-435, 130), d = -height(x, z); if (d < a || d > b || slope(x, z) > 1.2 || !clearOf(x, z, -5)) continue; if (k === 'schwefel' && Math.hypot(x - LM.schlot.x, z - LM.schlot.z) > 90) continue; W.nodes.push({ k, x, z, y: height(x, z), s: rr(.9, 1.35), a: R() * 6.28 }); c++; }
    }
    // Starthilfe rund um die Kapsel
    [['erz', 9, -5], ['erz', -8, -9], ['quarz', 12, 5], ['erz', 3, 13], ['quarz', -13, 3], ['quarz', 6, -14], ['kalk', -10, 10], ['traube', 14, -3], ['faser', -6, -14], ['faser', -15, -5], ['erz', 17, 9], ['traube', -4, 16]].forEach(([k, x, z]) => W.nodes.push({ k, x, z, y: height(x, z), s: 1.1, a: R() * 6 }));
    for (let i = 0; i < 26; i++) { const a = R() * 6.28, r = rr(4, 19), l = i < 19 ? LM.wrack : LM.vorposten, x = l.x + Math.cos(a) * r, z = l.z + Math.sin(a) * r; W.nodes.push({ k: 'schrott', x, z, y: height(x, z), s: rr(.9, 1.5), a: R() * 6 }); }
    W.nodes.forEach((n, i) => { n.id = i; n.m = new THREE.Matrix4().compose(V(n.x, n.y - .03, n.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, n.a, 0)), V(n.s, n.s, n.s)); });
  };

  /* ---------- Instanzen: nur, was in Sichtweite steht ---------- */
  W.meshes = scene => {
    const solid = TS.mat({ SWAY: 1 }), leaf = TS.mat({ SWAY: 1, LEAF: 1 }, { side: THREE.DoubleSide, gloss: .12 });
    for (const k in T) {
      const t = T[k], m = t.mesh = new THREE.InstancedMesh(t.geo(), (t.mat === 'leaf' ? leaf : solid).clone(), t.max);
      Object.assign(m.material.uniforms, TS.U, { uFade: { value: t.r } });
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(t.max * 3).fill(1), 3); m.frustumCulled = false; m.count = 0; scene.add(m);
    }
    W.nodeMesh = {};
    const nm = TS.mat({ SWAY: 1 }, { gloss: .5, side: THREE.DoubleSide }); Object.assign(nm.uniforms, { uFade: { value: 60 } });
    for (const k in NODE) { const m = W.nodeMesh[k] = new THREE.InstancedMesh(NODE[k]().build(), nm, 90); m.frustumCulled = false; m.count = 0; scene.add(m); }
  };
  let lx = 1e9, lz = 0, deep = false;
  W.dirty = () => { lx = 1e9; };
  W.stream = (cam, taken, q = 1) => {
    // In der Grotte zählt nur deren Bewuchs, darüber nur der des Grabens. Am Schacht sieht man beides
    const cv = W.cave, u = cv.inside(cam) > .4, both = Math.hypot(cam.x - cv.x, cam.z - cv.z) < 34 && cam.y < -150; if (u !== deep) { deep = u; lx = 1e9; }
    if (Math.hypot(cam.x - lx, cam.z - lz) < 4) return; lx = cam.x; lz = cam.z; const skip = o => !both && !!o.cv !== u;
    for (const k in T) {
      const t = T[k], m = t.mesh, r2 = (t.r * q + 4) ** 2, a = m.instanceMatrix.array, c = m.instanceColor.array; let n = 0;
      m.material.uniforms.uFade.value = t.r * q;
      for (const o of t.list) { const dx = o.x - lx, dz = o.z - lz; if (dx * dx + dz * dz > r2 || o.hide || skip(o)) continue; if (n >= t.max) break; a.set(o.m.elements, n * 16); c[n * 3] = o.c[0]; c[n * 3 + 1] = o.c[1]; c[n * 3 + 2] = o.c[2]; n++; }
      m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
    }
    for (const k in NODE) W.nodeMesh[k].count = 0;
    for (const o of W.nodes) { const dx = o.x - lx, dz = o.z - lz; if (dx * dx + dz * dz > 4100 || taken[o.id] !== undefined || o.gone || skip(o)) continue; const m = W.nodeMesh[o.k]; if (m.count >= 90) continue; m.instanceMatrix.array.set(o.m.elements, m.count++ * 16); }
    for (const k in NODE) { const m = W.nodeMesh[k]; m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; }
  };

  /* ---------- Landmarken ---------- */
  W.buildLandmarks = scene => {
    const hull = TS.mat({}, { side: THREE.DoubleSide, gloss: .15 });
    // Wrack: ein aufgerissener Schlepper
    {
      const g = new GB(), rust = (x, y, z) => mixC(C(0x7a4630), C(0x4a5a58), smooth(-.3, .4, noise(x * .7, z * .7 + y))), L = 24;
      const sec = t => { const w = 3.4 * Math.pow(Math.sin(clamp(t * .92 + .1) * Math.PI), .45), k = []; for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI; k.push([Math.cos(a) * w, 2.6 - Math.sin(a) * 3.4 * (.75 + .25 * w / 3.4)]); } return k; };
      for (let i = 0; i < 20; i++) { if (i === 11) continue; const a = sec(i / 20), b = sec((i + 1) / 20), br = i > 11 ? 1.6 : 0, z0 = i / 20 * L - L / 2 + br, z1 = z0 + L / 20; for (let j = 0; j < 8; j++) { if ((i * 7 + j * 5) % 23 < 2 || (i > 9 && i < 14 && j < 3)) continue; g.quad([a[j][0], a[j][1], z0], [b[j][0], b[j][1], z1], [b[j + 1][0], b[j + 1][1], z1], [a[j + 1][0], a[j + 1][1], z0], { c: rust }); } if (i % 5 < 3) g.quad([a[0][0] * .97, 2.3, z0], [b[0][0] * .97, 2.3, z1], [b[8][0] * .97, 2.3, z1], [a[8][0] * .97, 2.3, z0], { c: 0x4a4238 }); if (i % 3 === 0) for (let j = 0; j < 8; j++) g.tube([[a[j][0] * .96, a[j][1], z0], [a[j + 1][0] * .96, a[j + 1][1], z0]], .09, 1, 4, { c: 0x5a3626 }); }
      g.box(3.4, 2.6, 4, { at: [0, 3.6, -5.5], c: rust }); g.box(2.6, 1.6, 2.6, { at: [0, 5.6, -5.9], c: rust }); for (let i = -1; i < 2; i++) g.box(.7, .6, .1, { at: [i * .85, 5.8, -4.58], c: 0x0c1214 });
      g.cyl(.6, .7, 2.4, 12, { at: [0, 6, -8.2], rot: [-.25, 0, .15], c: 0xa8481c }); g.cyl(.1, .16, 7, 6, { at: [.4, 5.4, 4], rot: [.5, 0, .7], c: rust }); g.torus(.9, .12, 6, 18, { at: [2.4, 1.2, 9.4], rot: [.3, .8, 0], c: 0x3c3430 });
      const m = new THREE.Mesh(g.build(), hull), l = LM.wrack; m.position.set(l.x, height(l.x, l.z) + .3, l.z); m.rotation.set(.06, .7, .24); m.updateMatrix(); scene.add(m); l.y = m.position.y + 2;
      for (let i = -2; i < 3; i++) W.solids.push({ x: l.x + Math.sin(.7) * i * 4.6, y: l.y - .2, z: l.z + Math.cos(.7) * i * 4.6, r: 3.1 });
    }
    // Walgerippe an der Abbruchkante
    {
      const g = new GB(), b = (x, y, z) => mixC(C(0xd8d2be), C(0x8a9484), clamp(noise(x * .8, z * .8) + .4 - y * .05));
      for (let i = 0; i < 26; i++) { const z = i * .95 - 11, s = i < 20 ? 1 : 1 - (i - 20) * .12; g.ico(.42 * s, 1, { at: [0, 1.1 + Math.sin(i * .16) * 1.2, z], sc: [1.3, 1, .8], c: b }); }
      for (let i = 0; i < 11; i++) { const z = i * 1.25 - 8, r = 3.3 * Math.sin((i + 2) / 14 * 3.14), y = 1.2 + Math.sin((z + 11) / .95 * .16) * 1.2;[-1, 1].forEach(s => { if (i === 6 && s > 0) return; g.tube([[0, y, z], [s * r * .75, y + .9, z + .15], [s * r * 1.1, y + .1 - r * .3, z + .4], [s * r * .7, y - r * .95, z + .7]], .13, 8, 6, { c: b }); }); }
      g.add(rockGeo(1.5, 3, .25, 3, .7), { at: [0, 1, -14], sc: [1, 1, 2], c: b });[-1, 1].forEach(s => g.tube([[s * 1.1, .5, -13], [s * 1.6, .2, -16.5], [s * .3, .1, -20]], .24, 8, 6, { c: b }));
      const m = new THREE.Mesh(g.build(), hull), l = LM.gerippe; m.position.set(l.x, height(l.x, l.z) - .1, l.z); m.rotation.set(0, 1.1, .1); scene.add(m); l.y = m.position.y + 2;
    }
    // Heiße Schlote
    {
      const g = new GB(), l = LM.schlot; W.vents = [];
      [[0, 0, 7.5], [5, 3, 5], [-4, 5, 6], [-6, -4, 4], [3, -6, 5.5], [9, -3, 3.4]].forEach(([x, z, h]) => {
        const y = height(l.x + x, l.z + z);
        g.add(warp(new THREE.CylinderGeometry(.45, 1.7, h, 14, 9, true), v => { const a = Math.atan2(v.z, v.x), t = (v.y / h + .5), k = 1 + .32 * noise(a * 1.6 + x, v.y * .9 + z) + .15 * Math.sin(v.y * 4); v.x = v.x * k + Math.sin(v.y * .6 + x) * .3 * t; v.z *= k; }), { at: [x, y - (l.y || 0) + h / 2 - .5, z], c: (px, py, pz, lx, ly) => mixC(C(0x3a332e), C(0xb8622a), smooth(.2, .5, ly / h)), e: (px, py, pz, lx, ly) => smooth(.4, .5, ly / h) * 1.7 });
        W.vents.push([l.x + x + Math.sin(h * .3 + x) * .3, y + h - .6, l.z + z]); W.solids.push({ x: l.x + x, y: y + 1, z: l.z + z, r: 1.6 });
      });
      const m = new THREE.Mesh(g.build(), hull); m.position.set(l.x, 0, l.z); scene.add(m); l.y = height(l.x, l.z) + 4;
    }
    LM.vorposten.y = height(LM.vorposten.x, LM.vorposten.z) + 3;
  };
}
