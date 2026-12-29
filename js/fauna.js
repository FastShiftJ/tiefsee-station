// fauna.js – Fischarten: Körperbau und Verhalten
'use strict';
{
  const PI1 = Math.PI, { clamp, lerp, smooth, damp, rng, noise, C, mixC, V, GB, angDiff } = TS, W = TS.world, A = TS.atmo;
  const F = TS.fauna = { list: [], sp: {} };
  const R = Math.random, rr = (a, b) => a + R() * (b - a);

  /* ---------- Körperbau: Länge 1, Kopf bei z=+0.5 ---------- */
  // prof: [z, halbe Höhe, halbe Breite, Versatz y]; col(t, v) t=0 Schwanz..1 Kopf, v=-1 Bauch..1 Rücken
  const body = (g, prof, seg, col, e, n = 14) => {
    const P = t => { const f = t * (prof.length - 1), i = Math.min(f | 0, prof.length - 2), u = f - i, p0 = prof[Math.max(0, i - 1)], p1 = prof[i], p2 = prof[i + 1], p3 = prof[Math.min(prof.length - 1, i + 2)]; return [0, 1, 2, 3].map(k => { const a = p0[k] || 0, b = p1[k] || 0, c = p2[k] || 0, d = p3[k] || 0; return .5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u); }); };
    const pt = (t, a) => { const [z, h, w, y] = P(t); return [Math.cos(a) * Math.max(w, 0), y + Math.sin(a) * Math.max(h, 0), z]; };
    const nr = (t, a) => { const e2 = .01, p = pt(t, a), q = pt(Math.min(1, t + e2), a), q0 = pt(Math.max(0, t - e2), a), s = pt(t, a + .05), s0 = pt(t, a - .05); const u = V(q[0] - q0[0], q[1] - q0[1], q[2] - q0[2]), v = V(s[0] - s0[0], s[1] - s0[1], s[2] - s0[2]), m = v.cross(u); if (m.lengthSq() < 1e-14) return [0, 0, t > .5 ? 1 : -1]; m.normalize(); const o = V(Math.cos(a), Math.sin(a), 0); if (m.dot(o) < 0 && Math.abs(m.z) < .98) m.negate(); return [m.x, m.y, m.z]; };
    for (let i = 0; i < n; i++) for (let j = 0; j < seg; j++) {
      const t0 = i / n, t1 = (i + 1) / n, a0 = j / seg * 6.2832, a1 = (j + 1) / seg * 6.2832, T = [[t0, a0], [t1, a0], [t1, a1], [t0, a1]].reverse();
      const off = g.p.length / 3;
      T.forEach(([t, a]) => { const p = pt(t, a), m = nr(t, a), c = col(t, Math.sin(a), a, p); g.p.push(...p); g.n.push(...m); g.c.push(c[0], c[1], c[2]); g.a.push(e ? e(t, Math.sin(a), a, p) : 0, 0); });
      g.i.push(off, off + 1, off + 2, off, off + 2, off + 3);
    }
  };
  // Flosse als Fächer aus Punkten [z,y] bei x=0 oder frei im Raum
  const fin = (g, pts, c, e = 0) => { const p = pts.map(q => q.length === 2 ? [0, q[1], q[0]] : q); for (let i = 1; i < p.length - 1; i++) g.quad(p[0], p[i], p[i + 1], p[i + 1], { c, e }); };
  const eyes = (g, x, y, z, r, iris = 0xf0e6c0, e = 0) => [-1, 1].forEach(s => { g.ball(r, r < .027 ? 5 : 8, { at: [s * x, y, z], c: iris, e }); g.ball(r * .72, r < .027 ? 5 : 7, { at: [s * (x + r * .5), y, z + r * .12], c: 0x050608 }); });
  const sides = (g, x, y, z, l, h, c, e = 0) => [-1, 1].forEach(s => fin(g, [[s * x, y, z], [s * (x + l * .75), y - h * .5, z - l * .45], [s * (x + l * .7), y - h, z - l], [s * x, y - h * .4, z - l * .4]], c, e));
  const K = h => C(h);

  const GEO = {
    funke() { const g = new GB(), o = K(0xf4640e), w = K(0xfff2dc), d = K(0x23303c); body(g, [[-.42, .035, .015], [-.28, .06, .03], [-.05, .17, .07], [.18, .19, .085], [.36, .13, .07], [.5, .015, .015]], 8, (t, v) => { const b = Math.sin(t * 17 + .6); return b > .45 ? w : v > .82 ? d : mixC(o, w, clamp(-v * .9)); }); fin(g, [[-.4, 0], [-.62, .17], [-.55, .02], [-.62, -.17]], o); fin(g, [[.2, .17], [.02, .29], [-.2, .2], [-.24, .06]], o); fin(g, [[.0, -.15], [-.15, -.26], [-.26, -.06]], o); sides(g, .07, -.03, .18, .16, .08, w); eyes(g, .06, .045, .34, .026); return g; },
    silber() { const g = new GB(), a = K(0xdfeef2), b = K(0x2f6d86), y = K(0xf0d060); body(g, [[-.42, .02, .01], [-.28, .035, .02], [0, .09, .042], [.25, .092, .045], [.42, .055, .033], [.5, .01, .01]], 8, (t, v) => v > .55 ? b : v > .32 ? y : a); fin(g, [[-.4, 0], [-.6, .12], [-.5, 0], [-.6, -.12]], b); fin(g, [[.05, .08], [-.05, .15], [-.12, .07]], b); sides(g, .04, -.02, .24, .1, .05, a); eyes(g, .034, .015, .4, .02); return g; },
    falter() { const g = new GB(), y = K(0xffd23c), b = K(0x18141c), w = K(0xf6f4ee), bl = K(0x3a86e0); body(g, [[-.32, .05, .015], [-.2, .15, .03], [0, .32, .055], [.18, .3, .06], [.32, .14, .045], [.42, .045, .025], [.54, .02, .015]], 8, (t, v) => (t > .7 && t < .79) || (t > .16 && t < .24) ? b : t < .5 ? mixC(y, w, clamp(t * 1.5)) : v > .3 ? y : w, null, 18); fin(g, [[.12, .28], [-.05, .62], [-.62, .95], [-.3, .38], [-.26, .14]], y); fin(g, [[.1, -.26], [-.08, -.55], [-.55, -.82], [-.3, -.34], [-.26, -.14]], y); fin(g, [[-.3, 0], [-.46, .15], [-.43, 0], [-.46, -.15]], w); fin(g, [[-.62, .95], [-.8, 1.0], [-.55, .8]], bl); sides(g, .05, -.02, .12, .16, .08, w); eyes(g, .045, .06, .34, .03, 0x40a0f0); return g; },
    rochen() { const g = new GB(), a = K(0xb99a68), b = K(0x3f6f8a), w = K(0xe8dfc8); const S = 12, Z = 10, f = (u, v) => { const x = u * .72, r = 1 - Math.pow(Math.abs(u), 1.6), z = (v - .5) * (.92 * r + .04) + .06 - Math.abs(u) * .1; return [x, .085 * r * Math.sin(v * 3.14) * (1 - Math.abs(u) * .6), z]; }; for (let i = -S; i < S; i++) for (let j = 0; j < Z; j++) { const q = [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]].map(([p, q2]) => f(p / S, q2 / Z)); g.quad(...q, { c: (x, y, z) => noise(x * 14, z * 14) > .22 ? b : a }); const l = q.map(p => [p[0], -p[1] * .35, p[2]]).reverse(); g.quad(...l, { c: w }); } g.tube([[0, .01, -.36], [0, .02, -.7], [0, 0, -1.15]], .013, 6, 5, { c: 0x5c4a34 }); fin(g, [[-.55, .02], [-.68, .1], [-.66, .02]], b); eyes(g, .09, .085, .3, .028); return g; },
    kugel() { const g = new GB(), y = K(0xf2c84a), w = K(0xfff8e4), d = K(0x7a4a20); body(g, [[-.42, .04, .025], [-.3, .08, .06], [-.05, .25, .24], [.18, .27, .26], [.36, .17, .17], [.46, .07, .07]], 12, (t, v, a, p) => v < -.15 ? w : noise(p[0] * 16 + 3, p[2] * 16 + p[1] * 9) > .2 ? d : y, null, 14); for (let i = 0; i < 46; i++) { const a = i * 2.4, z = lerp(-.2, .32, (i * .618) % 1), r = .27 * Math.sqrt(Math.max(.1, 1 - Math.pow((z - .1) / .5, 2))); g.cyl(0, .012, .07, 4, { at: [Math.cos(a) * r, Math.sin(a) * r, z], rot: [0, 0, a - Math.PI / 2], c: w }); } fin(g, [[-.4, 0], [-.56, .1], [-.58, 0], [-.56, -.1]], y); fin(g, [[-.18, .16], [-.32, .28], [-.33, .1]], y); sides(g, .22, 0, .12, .15, .12, y); eyes(g, .14, .1, .33, .055, 0x60d8c0); return g; },
    schild() { const g = new GB(), s1 = K(0x5f7a3a), s2 = K(0x2f4424), sk = K(0xa8b070), be = K(0xe0cf90); g.add(new THREE.SphereGeometry(.3, 20, 12), { sc: [1, .5, 1.28], at: [0, .02, 0], c: (x, y, z) => { const n = Math.sin(x * 26) * Math.sin(z * 21 + Math.sin(x * 26) * .6); return y < -.02 ? be : n > .35 ? mixC(s1, K(0x9aa84a), .4) : n < -.05 ? s2 : s1; } }); for (let i = 0; i < 26; i++) { const a = i * 2.4, r = Math.sqrt(i / 26) * .2; g.cyl(.002, .012, rr(.05, .11), 4, { at: [Math.cos(a) * r, .17 - r * .22, Math.sin(a) * r * 1.2], rot: [rr(-.4, .4), 0, rr(-.4, .4)], c: 0x6ea03a }); } g.ball(.095, 12, { at: [0, .04, .47], sc: [.9, .85, 1.25], c: sk }); g.cyl(.06, .09, .16, 8, { at: [0, .03, .37], rot: [1.57, 0, 0], c: sk }); eyes(g, .07, .07, .52, .02, 0x101010);[-1, 1].forEach(s => { const L = 7; for (let i = 0; i < L; i++) { const f = t => [s * (.24 + t * .5), -.02 - t * .04, .2 - t * t * .34], wd = t => .11 * Math.sin(Math.min(1, t * .85 + .2) * 3.05) + .012, a = f(i / L), b = f((i + 1) / L), w0 = wd(i / L), w1 = wd((i + 1) / L); g.quad([a[0], a[1], a[2] + w0], [a[0], a[1], a[2] - w0], [b[0], b[1], b[2] - w1], [b[0], b[1], b[2] + w1], { c: (x, y, z) => noise(x * 20, z * 20) > .1 ? s2 : sk }); } fin(g, [[s * .17, -.03, -.27], [s * .32, -.05, -.42], [s * .26, -.05, -.52], [s * .1, -.03, -.36]], sk); }); return g; },
    nadel() { const g = new GB(), a = K(0x9a9a34), b = K(0x5c6a1c); body(g, [[-.5, .006, .006], [-.2, .013, .012], [.1, .02, .018], [.25, .026, .022], [.32, .016, .014], [.42, .01, .009], [.5, .012, .008]], 7, t => Math.sin(t * 60) > .2 ? a : b, null, 26); fin(g, [[.1, .02], [.02, .06], [-.08, .015]], a); for (let i = 0; i < 5; i++) { const z = .15 - i * .13;[-1, 1].forEach(s => fin(g, [[0, 0, z], [s * .055, .02, z - .06], [0, 0, z - .03]], b)); } eyes(g, .012, .008, .31, .008, 0xf0c040); return g; },
    jaeger() { const g = new GB(), d = K(0x3c5648), l = K(0xc2ccb4), m = K(0x7a8c4a); body(g, [[-.46, .025, .015], [-.32, .04, .03], [-.08, .085, .075], [.12, .105, .095], [.3, .085, .09], [.43, .045, .06, -.005], [.5, .012, .02, -.01]], 12, (t, v) => { const s = Math.sin(t * 34 + v * 2.2); return v < -.35 ? l : s > .35 && v > -.1 ? m : d; }, null, 20); fin(g, [[-.43, 0], [-.66, .27], [-.56, .03], [-.6, -.13]], d); fin(g, [[.12, .1], [-.06, .27], [-.1, .09]], d); fin(g, [[-.25, .04], [-.32, .09], [-.33, .03]], d);[-1, 1].forEach(s => fin(g, [[s * .08, -.03, .17], [s * .32, -.1, -.06], [s * .29, -.1, -.1], [s * .07, -.04, .03]], d)); for (let i = 0; i < 3; i++)[-1, 1].forEach(s => g.box(.004, .055, .006, { at: [s * (.092 - i * .001), 0, .24 - i * .025], c: 0x142018 })); eyes(g, .062, .03, .4, .014, 0xffb030, .25); for (let i = 0; i < 9; i++) g.cyl(.005, 0, .02, 3, { at: [(i - 4) * .011, -.028, .44 - Math.abs(i - 4) * .006], c: 0xffffff }); return g; },
    qualle(c1, c2, e) { const g = new GB(), a = K(c1), b = K(c2); g.add(new THREE.SphereGeometry(.5, 20, 8, 0, 6.2832, 0, 1.75), { sc: [1, .8, 1], c: (x, y, z) => { const n = Math.pow(Math.abs(Math.cos(Math.atan2(z, x) * 4)), 6); return mixC(a, b, n * .7); }, e: (x, y, z) => e * (.18 + .9 * Math.pow(Math.hypot(x, z) * 2, 3)) }); g.ball(.2, 10, { at: [0, .12, 0], sc: [1, .7, 1], c: b, e: e * 1.1 }); for (let i = 0; i < 12; i++) { const an = i / 12 * 6.28, r = i % 3 ? .42 : .15, L = i % 3 ? 1.3 : .95, w = i % 3 ? .012 : .05; for (let k = 0; k < 8; k++) { const y0 = -.02 - k / 8 * L, y1 = -.02 - (k + 1) / 8 * L, wx = Math.sin(an) * w, wz = -Math.cos(an) * w, o = (y, k2) => Math.sin(k2 * 1.3 + i) * .035; g.quad([Math.cos(an) * r - wx + o(0, k), y0, Math.sin(an) * r - wz], [Math.cos(an) * r + wx + o(0, k), y0, Math.sin(an) * r + wz], [Math.cos(an) * r + wx + o(0, k + 1), y1, Math.sin(an) * r + wz], [Math.cos(an) * r - wx + o(0, k + 1), y1, Math.sin(an) * r - wz], { c: b, e: e * .5 }); } } return g; },
    aal() { const g = new GB(), a = K(0x9fd8f0), b = K(0x24506a); body(g, [[-.5, .006, .003], [-.2, .02, .007], [.1, .028, .01], [.36, .026, .012], [.46, .018, .012], [.5, .005, .005]], 7, (t, v) => mixC(b, a, .5 + .5 * v), (t, v) => .12 + (Math.abs(v) < .3 && Math.sin(t * 70) > .1 ? 1.4 : 0), 34); for (let i = 0; i < 24; i++) { const z0 = -.46 + i * .035; g.quad([0, .015, z0], [0, .015, z0 + .035], [0, .05, z0 + .035], [0, .05, z0], { c: a, e: .5 }); } eyes(g, .01, .006, .45, .006, 0xffffff, 1); return g; },
    laterne() { const g = new GB(), d = K(0x2c2028), l = K(0x5c4450); body(g, [[-.4, .05, .02], [-.26, .1, .06], [0, .26, .18], [.2, .3, .23], [.36, .24, .21], [.45, .1, .15, -.1]], 12, (t, v, a, p) => mixC(d, l, .5 + .5 * noise(p[0] * 12, p[2] * 12 + p[1] * 8)), null, 14); g.ball(.2, 10, { at: [0, -.12, .28], sc: [1, .5, .9], c: d }); for (let i = 0; i < 13; i++) { const a = (i - 6) / 6 * 1.25, x = Math.sin(a) * .17, z = .28 + Math.cos(a) * .19, h = .06 + (i % 3) * .035; g.cyl(.011, .001, h, 4, { at: [x, .04 - h / 2, z], c: 0xe8e4d0 }); g.cyl(.001, .011, h, 4, { at: [x * .95, -.1 + h / 2, z + .01], c: 0xe8e4d0 }); } fin(g, [[-.38, 0], [-.6, .17], [-.56, 0], [-.6, -.15]], l); fin(g, [[-.1, .24], [-.24, .36], [-.3, .12]], l); sides(g, .19, -.05, .05, .17, .12, l); g.tube([[0, .27, .22], [0, .52, .34], [0, .5, .62], [0, .38, .72]], .01, 10, 5, { c: d }); g.ball(.05, 10, { at: [0, .35, .73], c: 0xa8ffd8, e: 2.6 }); eyes(g, .16, .13, .32, .03, 0xd0f0ff, .3); return g; },
    kalmar() { const g = new GB(), a = K(0xd8506a), b = K(0xffb4a0); body(g, [[-.5, .01, .01], [-.42, .05, .05], [-.2, .085, .085], [.05, .08, .08], [.14, .05, .05], [.24, .07, .075], [.32, .03, .03]], 12, (t, v, x, p) => noise(p[0] * 30, p[2] * 30 + p[1] * 20) > .1 ? a : b, (t, v) => .15 + .5 * (Math.sin(t * 40) > .7 ? 1 : 0), 18);[-1, 1].forEach(s => fin(g, [[s * .04, 0, -.46], [s * .25, .01, -.34], [s * .07, 0, -.16]], b, .3)); for (let i = 0; i < 8; i++) { const an = i / 8 * 6.28, L = i % 4 === 1 ? .62 : .38; g.tube([[Math.cos(an) * .03, Math.sin(an) * .03, .28], [Math.cos(an) * .07, Math.sin(an) * .07, .28 + L * .5], [Math.cos(an) * .04, Math.sin(an) * .04 - .03, .28 + L]], .012, 5, 4, { c: a, e: .2 }); } eyes(g, .07, .01, .22, .035, 0xfff0a0, .4); return g; },
    riese() {
      const g = new GB(), d = K(0x2c3c52), m = K(0x54708a), l = K(0xa8c0c8), gl = K(0x4ae0e8), o = K(0xff9a4a);
      body(g, [[-.5, .004, .004], [-.4, .012, .01], [-.25, .024, .02], [-.05, .05, .046], [.12, .068, .066], [.28, .066, .07], [.4, .05, .06], [.47, .03, .042], [.5, .008, .014]], 20, (t, v, a, p) => v < -.45 ? mixC(m, l, clamp(-v)) : mixC(d, m, clamp(.5 + .6 * noise(p[0] * 40 + 5, p[2] * 30 + p[1] * 20))), null, 52);
      for (let i = 0; i < 46; i++) { const z = .43 - i * .0185, k = clamp((z + .5) / .6), hw = .069 * Math.sin(clamp((.5 - z) * 2.4 + .25, 0, 1.57)) * Math.pow(k, .8);[-1, 1].forEach(s => { g.ball(.0034 * (i % 4 ? .7 : 1.25), 6, { at: [s * hw * .985, -.004 + .008 * Math.sin(i * .5), z], c: gl, e: 2.2 }); if (i % 3 === 0) g.ball(.0024, 5, { at: [s * hw * .72, -hw * .68, z], c: o, e: 2 }); }); }
      for (let k = 0; k < 6; k++) { const z = .27 - k * .085, L = .17 - Math.abs(k - .6) * .02;[-1, 1].forEach(s => { const x0 = .058 - k * .006; for (let i = 0; i < 6; i++) { const f = t => [s * (x0 + t * L), -.022 - t * .035, z - t * t * .075], w = t => .024 * Math.sin(Math.min(1, t * .8 + .25) * 3.05) + .002, a = f(i / 6), b = f((i + 1) / 6), w0 = w(i / 6), w1 = w((i + 1) / 6); g.quad([a[0], a[1], a[2] + w0], [a[0], a[1], a[2] - w0], [b[0], b[1], b[2] - w1], [b[0], b[1], b[2] + w1], { c: i > 4 ? gl : m, e: i > 4 ? .5 : 0 }); } }); }
      for (let i = 0; i < 12; i++) { const z = .2 - i * .05, h = .035 * Math.sin((i + 1) / 13 * 3.14), y = .066 * clamp((z + .5) / .62) + .0; fin(g, [[z, y - .01], [z - .03, y + h], [z - .042, y - .01]], m); }
      [-1, 1].forEach(s => { fin(g, [[s * .002, 0, -.44], [s * .09, .004, -.53], [s * .11, .004, -.58], [s * .02, 0, -.5]], m); g.ball(.0095, 12, { at: [s * .051, .012, .435], c: 0x0a0c10 }); g.torus(.0095, .0016, 6, 16, { at: [s * .055, .012, .436], rot: [0, 1.45 * s, 0], c: gl, e: 1.6 }); for (let i = 0; i < 3; i++) g.tube([[s * .02, -.028, .46 - i * .012], [s * .034, -.06, .47 - i * .02], [s * .03, -.1 - i * .015, .43 - i * .02]], .0018, 8, 4, { c: l }); });
      return g;
    },
    // Bewohner der Kristallgrotten
    spiegel() { const g = new GB(), a = K(0xf4e8ff), b = K(0x8fd0f0), p = K(0xf0a0d8); body(g, [[-.42, .02, .01], [-.26, .05, .022], [0, .15, .045], [.22, .15, .05], [.42, .07, .035], [.5, .015, .012]], 8, (t, v) => mixC(mixC(b, p, .5 + .5 * Math.sin(t * 9)), a, .5 + .5 * v)); fin(g, [[-.4, 0], [-.66, .2], [-.52, 0], [-.66, -.2]], p, .3); fin(g, [[.12, .13], [-.12, .3], [-.24, .1]], b, .2); fin(g, [[.05, -.13], [-.14, -.26], [-.24, -.09]], b, .2); sides(g, .045, -.02, .2, .13, .08, a); return g; },
    olm() { const g = new GB(), a = K(0xf6c4c8), b = K(0xe08a98); body(g, [[-.5, .03, .003], [-.3, .05, .012], [0, .045, .036], [.25, .045, .042], [.36, .04, .038], [.44, .034, .042], [.5, .012, .022]], 9, (t, v) => mixC(b, a, .55 + .45 * v), () => .08, 30); [-1, 1].forEach(s => { for (let k = 0; k < 3; k++) { const z = .33 - k * .022; g.tube([[s * .035, .02, z], [s * .1, .06 + k * .02, z - .03], [s * .14, .05 + k * .03, z - .09]], .006, 5, 4, { c: 0xff4a6a, e: .55 }); for (let i = 0; i < 4; i++) fin(g, [[s * (.06 + i * .022), .045 + k * .015, z - .02 - i * .015], [s * (.075 + i * .024), .09 + k * .02, z - .05 - i * .018], [s * (.068 + i * .022), .045 + k * .015, z - .045 - i * .015]], 0xff5a78, .5); } g.tube([[s * .035, -.02, .24], [s * .09, -.05, .22], [s * .1, -.075, .26]], .009, 5, 5, { c: a }); g.tube([[s * .025, -.02, -.12], [s * .07, -.05, -.15], [s * .075, -.075, -.11]], .009, 5, 5, { c: a }); }); return g; },
    krabbe() { const g = new GB(), a = K(0x6a5a80), b = K(0x9a88b8); g.add(new THREE.SphereGeometry(.24, 16, 10), { at: [0, .16, 0], sc: [1.15, .5, .85], c: (x, y, z) => mixC(a, b, noise(x * 16, z * 16) * .5 + .5) }); [-1, 1].forEach(s => { for (let i = 0; i < 4; i++) { const z = .13 - i * .095; g.tube([[s * .2, .15, z], [s * .4, .25, z * 1.5], [s * .54, .0, z * 1.9]], .017, 6, 5, { c: b }); } g.tube([[s * .16, .15, .16], [s * .28, .2, .32], [s * .16, .13, .42]], .028, 6, 6, { c: b }); g.ball(.06, 8, { at: [s * .13, .13, .45], sc: [.8, .7, 1.4], c: 0xd890c0 }); g.cyl(.008, .008, .09, 5, { at: [s * .06, .26, .19], c: a }); g.ball(.02, 6, { at: [s * .06, .31, .19], c: 0x101014 }); }); [[0, 0, .34, .06], [.1, -.06, .24, .045], [-.11, -.04, .28, .05], [.02, -.14, .2, .04], [-.05, .09, .19, .04]].forEach(([x, z, h, r], i) => { g.cyl(r * .8, r, h, 6, { at: [x, .24 + h / 2, z], rot: [z * 2, 0, -x * 3], c: 0xff9ad8, e: .5 }); g.add(new THREE.ConeGeometry(r * .8, r * 1.8, 6), { at: [x * (1 + h), .24 + h + r * .8, z * (1 + h)], rot: [z * 2, 0, -x * 3], c: 0xffd8f0, e: .8 }); }); return g; },
    waechter() {
      const g = new GB(), d = K(0x3a3448), m = K(0x6a5f7c), l = K(0xb8a890), gl = K(0xffb04a);
      body(g, [[-.5, .02, .008], [-.38, .035, .018], [-.2, .08, .055], [.0, .125, .1], [.16, .15, .13], [.3, .145, .135], [.42, .1, .105, .01], [.48, .05, .06, .02]], 18, (t, v, a, p) => v < -.5 ? mixC(m, l, clamp(-v)) : t > .56 && Math.abs(Math.sin(t * 30 + Math.abs(a - 1.57) * 1.6)) < .16 ? d : mixC(d, m, clamp(.55 + .6 * noise(p[0] * 30, p[2] * 24 + p[1] * 18))), null, 30);
      for (let i = 0; i < 5; i++) { const z = .08 + i * .075; [-1, 1].forEach(s => g.torus(.142 - Math.abs(i - 2.4) * .006, .006, 5, 14, { at: [0, 0, z], arc: 1.3, rot: [0, 0, s > 0 ? -.3 : PI1 - 1], c: l })); }
      [-1, 1].forEach(s => { g.tube([[s * .07, -.045, .47], [s * .09, -.09, .4], [s * .1, -.1, .28]], .022, 6, 6, { c: l }); for (let i = 0; i < 3; i++) g.cyl(.0, .014, .06 - i * .012, 4, { at: [s * (.03 + i * .022), -.035, .485 - i * .02], rot: [3.14, 0, 0], c: 0xf4ecd8 }); for (let i = 0; i < 2; i++) g.cyl(.0, .013, .05, 4, { at: [s * (.04 + i * .02), -.075, .455 - i * .02], c: 0xf4ecd8 }); g.ball(.021, 10, { at: [s * .1, .045, .4], c: gl, e: 1.8 }); g.torus(.028, .008, 6, 14, { at: [s * .1, .045, .4], rot: [0, 1.2 * s, 0], c: d }); fin(g, [[s * .11, -.06, .2], [s * .32, -.12, .02], [s * .27, -.12, -.06], [s * .1, -.05, .05]], m); for (let i = 0; i < 7; i++) g.ball(.007, 5, { at: [s * (.128 - i * .016), .0, .12 - i * .07], c: gl, e: 1.6 }); });
      fin(g, [[-.42, 0], [-.68, .24], [-.56, .02], [-.64, -.18]], m); fin(g, [[.02, .12], [-.12, .24], [-.22, .07]], d); fin(g, [[-.24, .05], [-.33, .11], [-.36, .03]], d); return g;
    }
  };

  /* ---------- Arten ---------- */
  // zone 0 Riff, 1 Tangwald, 2 Graben; n = Tiere je Gruppe, gr = Gruppen; kind = Bewegungsart im Shader
  const SP = {
    funke: { kind: 0, zone: 0, gr: 5, n: 14, len: [.32, .46], sp: 1.7, beh: 'school', gloss: .5, h: [1, 3.5], hand: 'fisch' },
    silber: { kind: 0, zone: 1, gr: 2, n: 44, len: [.42, .55], sp: 2.4, beh: 'school', gloss: 1.1, h: [4, 14] },
    falter: { kind: 0, zone: 0, gr: 5, n: 2, len: [.4, .5], sp: .9, beh: 'pair', gloss: .3, h: [.8, 2.2] },
    rochen: { kind: 1, zone: 0, gr: 3, n: 1, len: [1.7, 2.3], sp: 1.5, beh: 'ray', gloss: .2, h: [.7, 1.4] },
    kugel: { kind: 0, zone: 0, gr: 4, n: 1, len: [.5, .7], sp: .8, beh: 'puffer', gloss: .35, h: [1, 3] },
    schild: { kind: 4, zone: 0, gr: 2, n: 1, len: [1.7, 2.2], sp: 1.1, beh: 'turtle', gloss: .2, h: [2, 5] },
    nadel: { kind: 0, zone: 1, gr: 4, n: 3, len: [.9, 1.3], sp: .5, beh: 'needle', gloss: .2, h: [2, 9] },
    jaeger: { kind: 0, zone: 1, gr: 2, n: 1, len: [3.3, 3.9], sp: 2.3, beh: 'hunter', gloss: .35, h: [3, 10] },
    seide: { kind: 2, zone: 1, gr: 3, n: 4, len: [.9, 1.6], sp: .4, beh: 'jelly', gloss: .8, h: [4, 16], glow: [.5, .7, .9], gk: .16, gs: .16 },
    glut: { kind: 2, zone: 2, gr: 4, n: 6, len: [.7, 1.7], sp: .35, beh: 'jelly', gloss: .5, h: [3, 22], glow: [1, .42, .12], gk: .5, gs: .5 },
    aal: { kind: 3, zone: 2, gr: 3, n: 2, len: [2.6, 4], sp: 1.6, beh: 'eel', gloss: .6, h: [3, 14], glow: [.3, .8, 1], gk: .28, gs: .35 },
    laterne: { kind: 0, zone: 2, gr: 3, n: 1, len: [1.1, 1.5], sp: .5, beh: 'angler', gloss: .3, h: [1.6, 3] },
    kalmar: { kind: 0, zone: 2, gr: 2, n: 4, len: [.8, 1.1], sp: 1.3, beh: 'squid', gloss: .7, h: [4, 14], glow: [1, .35, .4], gk: .25, gs: .3 },
    riese: { kind: 5, zone: 2, gr: 1, n: 1, len: [46, 46], sp: 2.6, beh: 'giant', gloss: .25, h: [18, 30] },
    spiegel: { kind: 0, zone: 3, gr: 3, n: 16, len: [.32, .5], sp: 1.3, beh: 'school', gloss: 1.2, h: [0, 0], glow: [.75, .6, 1], gk: .05, gs: .3 },
    olm: { kind: 3, zone: 3, gr: 3, n: 1, len: [1.1, 1.6], sp: .7, beh: 'olm', gloss: .7, h: [0, 0] },
    krabbe: { kind: 6, zone: 3, gr: 8, n: 1, len: [.7, 1.2], sp: 3, beh: 'crab', gloss: .4, h: [0, 0], glow: [1, .5, .85], gk: .16, gs: .3 },
    waechter: { kind: 0, zone: 3, gr: 1, n: 1, len: [9, 9], sp: 2.3, beh: 'guard', gloss: .3, h: [0, 0] }
  };
  F.SP = SP;
  F.geo = k => (k === 'seide' ? GEO.qualle(0xb8d4ea, 0xf4d8ee, .1) : k === 'glut' ? GEO.qualle(0x8a2c14, 0xff8a30, 1) : GEO[k]()).build();
  F.mat = k => TS.mat({ FISH: SP[k].kind }, { gloss: SP[k].gloss, side: THREE.DoubleSide });

  F.build = scene => {
    F.scene = scene; F.groups = []; F.list = []; const Q = rng(77), qq = (a, b) => a + Q() * (b - a); // feste Größen: im Mehrspieler sehen alle dieselben Tiere
    for (const k in SP) {
      const s = SP[k], tot = s.gr * s.n, g = F.geo(k); s.k = k;
      s.iF = new THREE.InstancedBufferAttribute(new Float32Array(tot * 4), 4); g.setAttribute('iF', s.iF);
      s.mesh = new THREE.InstancedMesh(g, F.mat(k), tot); s.mesh.frustumCulled = false; scene.add(s.mesh);
      for (let i = 0; i < s.gr; i++) {
        const G = { k, s, m: [], n: F.groups.length, off: true, home: V(0, -500, 0), goal: V(), t: rr(0, 9), mode: 0, alert: 0 }; F.groups.push(G);
        for (let j = 0; j < s.n; j++) { const e = { k, s, G, i: i * s.n + j, j, p: V(0, -500, 0), v: V(0, 0, .1), f: V(0, 0, 1), L: qq(...s.len), ph: qq(0, 6), am: .1, gl: 1, ti: Q() < .3 ? Q() * .5 : 0, t: rr(0, 20), st: 0, puff: 1, sees: 0 }; e.n = F.list.length; G.m.push(e); F.list.push(e); }
      }
    }
    F.giant = SP.riese && F.groups.find(g => g.k === 'riese').m[0];
  };
  const _a = V(), _b = V(), _c = V(), _d = V(), M = new THREE.Matrix4(), UP = V(0, 1, 0);
  const swimY = (x, z, s, k = R()) => { const h = W.height(x, z); return Math.min(-1.6, h + lerp(s.h[0], s.h[1], k)); };
  // Gruppe außerhalb der Sicht neu ansiedeln, damit rund um den Taucher immer Leben ist
  const spawn = (G, cam, first) => {
    const s = G.s;
    if (G.k === 'riese') { const a = R() < .5 ? -1 : 1, x = clamp(cam.x + a * rr(95, 130), -250, 250); G.home.set(x, 0, -352 + rr(-18, 18)); G.home.y = Math.max(W.height(G.home.x, G.home.z) + 34, -150); }
    else for (let i = 0; i < 24; i++) { const a = R() * 6.28, d = first ? rr(14, 85) : s.zone ? rr(48, 84) : rr(58, 90), x = cam.x + Math.cos(a) * d, z = cam.z + Math.sin(a) * d; if (Math.abs(x) > 285 || i < 23 && F.seen && F.seen.some(q => q.pos !== cam && Math.hypot(q.pos.x - x, q.pos.z - z) < 42) || z > 140 || z < -440 || W.zoneId(x, z) !== s.zone) { if (i === 23) { G.home.set(0, -500, 0); G.off = true; return; } continue; } G.home.set(x, swimY(x, z, s), z); break; }
    G.off = false; G.goal.copy(G.home); G.t = 0; G.mode = 0;
    for (const e of G.m) { const r = s.beh === 'school' ? 2.5 : s.beh === 'jelly' ? 9 : 2; e.p.set(G.home.x + rr(-r, r), G.home.y + rr(-r, r) * .5, G.home.z + rr(-r, r)); e.v.set(rr(-1, 1), 0, rr(-1, 1)); e.st = 0; e.t = rr(0, 10); e.plant = null; e.gl = 1; }
  };
  const wander = (G, s, r, dt) => { G.t -= dt; if (G.t < 0 || G.goal.distanceTo(G.home) > r * 2.5) { G.t = rr(5, 13); const a = R() * 6.28, d = rr(.3, 1) * r, x = G.home.x + Math.cos(a) * d, z = G.home.z + Math.sin(a) * d; if (W.zoneId(x, z) === s.zone) G.goal.set(x, swimY(x, z, s), z); else G.goal.copy(G.home); } };
  // Zielgeschwindigkeit d (Vektor) weich übernehmen
  const steer = (e, d, k, dt) => { e.v.x = damp(e.v.x, d.x, k, dt); e.v.y = damp(e.v.y, d.y, k, dt); e.v.z = damp(e.v.z, d.z, k, dt); };
  const toward = (e, g, sp) => _a.copy(g).sub(e.p).setLength(sp);

  const BEH = {
    school(e, dt, P, G) {
      const s = e.s, n = G.m.length, dp = e.p.distanceTo(P.pos), night = 1 - P.day; let cx = 0, cy = 0, cz = 0, ax = 0, ay = 0, az = 0, vx = 0, vy = 0, vz = 0, c = 0;
      const st = n > 20 ? 3 : 1, o0 = (e.j + P.frame) % st;
      for (let i = o0; i < n; i += st) { const q = G.m[i]; if (q === e) continue; const dx = q.p.x - e.p.x, dy = q.p.y - e.p.y, dz = q.p.z - e.p.z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > 30) continue; c++; cx += dx; cy += dy; cz += dz; vx += q.v.x; vy += q.v.y; vz += q.v.z; const m = e.L * 1.7; if (d2 < m * m) { const w = 1 / (d2 + .02); ax -= dx * w; ay -= dy * w; az -= dz * w; } }
      const sp = s.sp * (1 - night * .5); toward(e, G.goal, sp * .75);
      if (G.mode === 1) { const dx = e.p.x - G.goal.x, dz = e.p.z - G.goal.z, r = Math.hypot(dx, dz) || 1, tr = 2.2 + (e.j % 7) * .32; _a.set(-dz / r * 3 - dx / r * (r - tr) * 1.5, (G.goal.y + ((e.j % 11) - 5) * .5 - e.p.y) * .6, dx / r * 3 - dz / r * (r - tr) * 1.5); }
      if (c) { const k = G.mode === 1 ? .1 : .5; _a.x += cx / c * k + vx / c * .45 + ax * .35; _a.y += cy / c * k + vy / c * .3 + ay * .3; _a.z += cz / c * k + vz / c * .45 + az * .35; }
      const fr = 3.2 + P.speed * .7; let turn = 2.4;
      if (dp < fr) { _b.copy(e.p).sub(P.pos).setLength((1 - dp / fr) * 9); _b.y *= .5; _a.add(_b); turn = 7; e.sc = 1; }
      e.sc = Math.max(0, (e.sc || 0) - dt * .7); const mx = sp * (1.2 + e.sc * 2.2); if (_a.length() > mx) _a.setLength(mx);
      steer(e, _a, turn, dt); e.am = .1 + e.v.length() * .025; e.rate = 5 + e.v.length() * 4;
    },
    pair(e, dt, P, G) { // Paare umkreisen einander und zupfen an Korallen
      e.t -= dt; const o = G.m[1 - e.j]; if (e.t < 0) { e.t = rr(3, 7); e.st = e.st ? 0 : 1; }
      if (e.p.distanceTo(P.pos) < 2.6) { _a.copy(e.p).sub(P.pos).setLength(3.2); _a.y *= .3; }
      else if (o.p.distanceTo(e.p) > 1.6) toward(e, o.p, 1.4); else if (e.st) { _a.set(Math.sin(e.t * 2 + e.j * 3) * .25, G.home.y - .6 - e.p.y, Math.cos(e.t * 2 + e.j * 3) * .25); } else { toward(e, G.goal, e.s.sp); _a.x += Math.sin(P.t + e.j * 3) * .6; _a.z += Math.cos(P.t + e.j * 3) * .6; }
      steer(e, _a, 2.2, dt); e.am = .07; e.rate = 6;
    },
    ray(e, dt, P, G) { // vergräbt sich im Sand, wenn man näher kommt
      const d = e.p.distanceTo(P.pos), h = W.height(e.p.x, e.p.z); e.t -= dt;
      if (e.st === 0 && d < 6.5 && P.speed > .6) { e.st = 1; e.t = rr(8, 13); }
      if (e.st === 1) { _a.set(0, (h + .04 - e.p.y) * 2, 0); steer(e, _a, 3, dt); e.am = damp(e.am, .02, 3, dt); if (e.p.y - h < .3 && !e.dust) { e.dust = 1; for (let i = 0; i < 9; i++) A.bubble(e.p.x + rr(-.7, .7), h + .1, e.p.z + rr(-.7, .7), .012, .35); } if (e.t < 0) { e.st = d < 2.4 ? 2 : 0; e.dust = 0; e.t = 3; } }
      else { toward(e, G.goal, e.s.sp * (e.st === 2 ? 3 : 1)); _a.y = (h + 1.1 - e.p.y) * 1.4; steer(e, _a, 1.1, dt); e.am = damp(e.am, .75, 2, dt); if (e.st === 2 && e.t < 0) e.st = 0; }
      e.rate = 3.2;
    },
    puffer(e, dt, P, G) { // neugierig, bläst sich bei Bedrängung auf
      const d = e.p.distanceTo(P.pos); if (d < 1.9 || (d < 4 && P.speed > 3.6)) e.st = 1; else if (e.st && d > 4.5) e.st = 0;
      if (e.st) { _a.copy(e.p).sub(P.pos).setLength(.9); _a.y += .15; } else if (d < 11) { toward(e, P.pos, d > 3 ? 1 : 0); _a.y += Math.sin(P.t * 1.3 + e.i) * .15; if (d < 3.2) { _b.copy(P.pos).sub(e.p).normalize().multiplyScalar(.05); _a.copy(_b); } } else toward(e, G.goal, .7);
      e.puff = damp(e.puff, e.st ? 1.75 : 1, e.st ? 6 : 1.2, dt); steer(e, _a, 1.6, dt); e.am = .06; e.rate = 9; e.sees = d < 11 && !e.st ? 1 : 0;
    },
    turtle(e, dt, P, G) { // taucht regelmäßig zum Atmen auf
      e.t -= dt; if (e.st === 0 && e.t < -45) e.st = 1;
      if (e.st === 1) { _a.set(e.f.x * .8, .9, e.f.z * .8); if (e.p.y > -1) { e.st = 2; e.t = 5; for (let i = 0; i < 6; i++) A.bubble(e.p.x, e.p.y, e.p.z, .03); } } else if (e.st === 2) { _a.set(e.f.x * .3, (-.85 - e.p.y), e.f.z * .3); if (e.t < 0) { e.st = 0; e.t = rr(0, 15); } } else toward(e, G.goal, e.s.sp);
      steer(e, _a, .7, dt); e.am = .3 + e.v.length() * .15; e.rate = 2.2;
    },
    needle(e, dt, P, G) { // hängt senkrecht am Tang und versteckt sich hinter dem Stängel
      if (!e.plant) { let b = null, bd = 400; for (const o of W.types.kelp.list) { const d = (o.x - G.home.x) ** 2 + (o.z - G.home.z) ** 2 + ((o.x * 7 + e.i * 31) % 50); if (d < bd) { bd = d; b = o; } } e.plant = b || G.home; }
      const o = e.plant, a = Math.atan2(o.z - P.pos.z, o.x - P.pos.x), near = Math.hypot(P.pos.x - o.x, P.pos.z - o.z) < 9, an = near ? a + Math.sin(e.i) * .3 : e.i * 2 + P.t * .06;
      _b.set(o.x + Math.cos(an) * .55, clamp(G.home.y + Math.sin(P.t * .13 + e.i) * 2, W.height(o.x, o.z) + 1, -2), o.z + Math.sin(an) * .55); _a.copy(_b).sub(e.p).multiplyScalar(1.4); if (_a.length() > 1.6) _a.setLength(1.6); steer(e, _a, 2, dt); e.vert = 1; e.am = .02; e.rate = 3;
    },
    hunter(e, dt, P, G) { // Tangschleicher: nachts mutig, schlägt zu, wenn man wegsieht
      const d = e.p.distanceTo(P.pos), night = 1 - P.day, brave = night > .5 ? 1 : P.hp < 45 ? .7 : .25; e.t -= dt; e.cool = (e.cool || 0) - dt;
      _b.copy(e.p).sub(P.pos).normalize(); const seen = _b.dot(P.dir) > .72; const out = P.inside || P.pos.y > -.6;
      if (P.pulse && d < 22) { e.st = 3; e.t = 9; e.cool = 45; }
      if (e.st === 0 && d < 30 && !out && e.cool < 0) { e.st = 1; e.t = rr(9, 18) / (brave + .3); F.onNotice && F.onNotice(e, P); }
      let sp = e.s.sp;
      if (e.st === 1) { const a = Math.atan2(e.p.z - P.pos.z, e.p.x - P.pos.x) + .5, r = seen ? 15 : 10; _c.set(P.pos.x + Math.cos(a) * r, P.pos.y + Math.sin(P.t * .4) * 2, P.pos.z + Math.sin(a) * r); toward(e, _c, sp * 1.25); if (out || d > 44) e.st = 0; if (e.t < 0) { if (R() < brave && !seen) { e.st = 2; e.t = 5; F.onCharge && F.onCharge(e, P); } else e.t = rr(3, 7); if (brave < .5 && R() < .4) { e.st = 0; e.cool = 25; } } if (P.lamp && seen && d < 13) { e.lit = (e.lit || 0) + dt; if (e.lit > 2.2) { e.st = 3; e.t = 6; e.lit = 0; e.cool = 22; } } else e.lit = 0; }
      else if (e.st === 2) { toward(e, P.pos, 9.5); if (d < 1.9) { F.onBite && F.onBite(e, 20, P); e.st = 3; e.t = 7; e.cool = 40; } if (e.t < 0 || out) { e.st = 3; e.t = 4; e.cool = 20; } }
      else if (e.st === 3) { _a.copy(e.p).sub(P.pos).setLength(6); _a.y *= .3; if (e.t < 0) { e.st = 0; } } else toward(e, G.goal, sp);
      steer(e, _a, e.st === 2 ? 4 : 1.5, dt); e.am = .11 + e.v.length() * .008; e.rate = 2.2 + e.v.length() * .95;
    },
    jelly(e, dt, P, G) { // steigt nachts auf, sinkt tagsüber ab; nesselt bei Berührung
      const s = e.s, h = W.height(e.p.x, e.p.z), k = s.zone === 1 ? lerp(.75, .15, P.day) : .3 + .5 * ((e.i * .37) % 1), ty = Math.min(-2.5, h + lerp(s.h[0], s.h[1], k) + (e.i % 5) * 1.3), pu = Math.max(0, Math.cos(e.ph));
      _a.set(G.goal.x + Math.sin(e.i * 9) * 8 - e.p.x, 0, G.goal.z + Math.cos(e.i * 9) * 8 - e.p.z).setLength(.18); _a.y = clamp((ty - e.p.y) * .2, -.3, .35) + pu * .45 - .16; steer(e, _a, 1.2, dt); e.am = .2; e.rate = 1.9; e.upright = 1;
      e.gl = .7 + .5 * pu; if (e.p.distanceTo(P.pos) < .6 + e.L * .35 && !P.inside) F.onSting && F.onSting(e, P);
    },
    eel(e, dt, P, G) { // Geisteraal: folgt dem Licht der Lampe
      const d = e.p.distanceTo(P.pos); if (P.lamp && d < 26) { _c.copy(P.pos).addScaledVector(P.dir, 5.5); _c.x += Math.cos(P.t * .7 + e.j * 3) * 2.6; _c.z += Math.sin(P.t * .7 + e.j * 3) * 2.6; _c.y += Math.sin(P.t * .5 + e.i) * 1.2; toward(e, _c, 2.3); e.sees = 1; } else { toward(e, G.goal, e.s.sp); e.sees = 0; _a.y += Math.sin(P.t * .6 + e.i * 2) * .7; _a.x += Math.cos(P.t * .5 + e.i) * .8; }
      steer(e, _a, 1.2, dt); e.am = .055; e.rate = 4.5; e.gl = damp(e.gl, e.sees ? 1.7 : .8, 1, dt);
    },
    angler(e, dt, P, G) { // Laternenmaul: wartet reglos, schnappt aus der Nähe zu
      const d = e.p.distanceTo(P.pos); e.t -= dt; e.cool = (e.cool || 0) - dt;
      if (P.pulse && d < 16) { e.st = 2; e.t = 8; }
      if (e.st === 0) { _a.set(Math.sin(P.t * .3 + e.i) * .12, (W.height(e.p.x, e.p.z) + 2 - e.p.y) * .4 + Math.sin(P.t + e.i) * .06, Math.cos(P.t * .27 + e.i) * .12); if (d < 14 && !P.inside) { _b.copy(P.pos).sub(e.p).normalize().multiplyScalar(.12); _a.add(_b); } if (d < 5.2 && e.cool < 0 && !P.inside) { e.st = 1; e.t = 1.1; F.onCharge && F.onCharge(e, P); } }
      else if (e.st === 1) { toward(e, P.pos, 8.5); if (d < 1.3) { F.onBite && F.onBite(e, 24, P); e.st = 2; e.t = 6; e.cool = 25; } if (e.t < 0) { e.st = 0; e.cool = 8; } } else { _a.copy(e.p).sub(P.pos).setLength(3); _a.y *= .2; if (e.t < 0) e.st = 0; }
      steer(e, _a, e.st === 1 ? 9 : 1.3, dt); e.am = .05 + e.v.length() * .015; e.rate = 2.5 + e.v.length(); e.gl = e.st === 2 ? .15 : 1 + .25 * Math.sin(P.t * 2.3 + e.i);
    },
    squid(e, dt, P, G) { // Blinkkalmar: antwortet auf Lampensignale, flieht rückwärts mit Tintenwolke
      const d = e.p.distanceTo(P.pos); e.t -= dt; if (P.blink && d < 32) e.fl = 2.4 + e.j * .18;
      e.fl = Math.max(0, (e.fl || 0) - dt); e.gl = e.fl > 0 && e.fl < 2.4 ? (Math.sin(e.fl * 16) > 0 ? 3.4 : .15) : .7 + .3 * Math.sin(P.t * 1.4 + e.i * 1.7);
      if (d < 4 && P.speed > 2.4 && e.st === 0) { e.st = 1; e.t = 2.4; for (let i = 0; i < 6; i++) A.bubble(e.p.x + rr(-.2, .2), e.p.y, e.p.z + rr(-.2, .2), .02, .5); }
      if (e.st) { _a.copy(e.p).sub(P.pos).setLength(8 * clamp(e.t / 1.5 + .2)); if (e.t < 0) e.st = 0; } else { toward(e, G.goal, e.s.sp * (.6 + .5 * Math.max(0, Math.sin(P.t * 1.8 + e.j)))); _a.x += Math.sin(e.i * 4 + P.t * .2) * .7; _a.y += Math.cos(e.i * 3 + P.t * .4) * .3; if (e.fl > 0 && d > 6) { toward(e, P.pos, 1.2); } }
      steer(e, _a, e.st ? 5 : 1, dt); e.back = 1; e.am = .05; e.rate = 4 + e.v.length();
    },
    // Grabenwanderer: scheut Lampe, Lärm und Hast. Wer still im Dunkeln treibt, wird umkreist.
    giant(e, dt, P, G) {
      const d = e.p.distanceTo(P.pos); e.t -= dt; const calm = !P.lamp && P.speed < 2.2 && !P.inside, scare = q => { const l = e.p.distanceTo(q.pos); return (!q.inside || q.ride) && l < 75 && ((q.lamp && q.dir.dot(_b.copy(e.p).sub(q.pos).normalize()) > .55) || (q.speed > 5.2 && l < 48) || q.pulse); };
      if (e.st !== 2 && (F.seen ? F.seen.some(scare) : scare(P))) { e.fear = (e.fear || 0) + dt * (P.pulse ? 60 : 1); if (e.fear > 1.1) { e.st = 2; e.t = 26; e.fear = 0; F.onFlee && F.onFlee(e, P); } } else e.fear = Math.max(0, (e.fear || 0) - dt * .4);
      e.calm = calm && d < 85 ? (e.calm || 0) + dt : Math.max(0, (e.calm || 0) - dt * 2);
      if (e.st === 0 && e.calm > 5) { e.st = 1; F.onCurious && F.onCurious(e, P); } if (e.st === 1 && e.calm <= 0) e.st = 0;
      if (e.st === 2) { _a.copy(e.p).sub(P.pos); _a.y = 0; _a.setLength(12); _a.z += (-352 - e.p.z) * .15; _a.y = -1.2; if (e.t < 0) { e.st = 0; if (d > 110) { spawn(G, P.pos); } } }
      else if (e.st === 1) { const a = Math.atan2(e.p.z - P.pos.z, e.p.x - P.pos.x) + .55, r = 27; _c.set(P.pos.x + Math.cos(a) * r, P.pos.y - 3 + Math.sin(P.t * .1) * 5, P.pos.z + Math.sin(a) * r); toward(e, _c, 3.6); }
      else { e.side = e.side || 1; if (e.p.x > 235) e.side = -1; if (e.p.x < -235) e.side = 1; _c.set(e.p.x + e.side * 40, W.height(e.p.x + e.side * 20, -352) + 36 + Math.sin(P.t * .03) * 9, -352 + Math.sin(e.p.x * .02) * 16); toward(e, _c, e.s.sp); if (d > 130 && P.zone === 2) { const q = clamp((P.pos.x - e.p.x) / 40, -1, 1); e.side = q > 0 ? 1 : -1; } }
      steer(e, _a, e.st === 2 ? .8 : .28, dt); e.gl = damp(e.gl, e.st === 2 ? 0 : e.st === 1 ? 1.5 + .5 * Math.sin(P.t * 1.1) : .55 + .25 * Math.sin(P.t * .5), 1.2, dt); e.am = .055 + (e.st === 2 ? .03 : 0); e.rate = e.st === 2 ? 2.6 : .95;
    }
  };

  /* ---------- Kristallgrotten: Tiere bleiben in ihren Hallen ---------- */
  const cave = W.cave, hallOf = G => cave.halls[(G.n * 7 + (G.k === 'krabbe' ? G.n : 0)) % 4];
  Object.assign(BEH, {
    olm(e, dt, P, G) { // blind: kommt zu allem, was stillhält, und flieht vor Hast
      const d = e.p.distanceTo(P.pos); e.t -= dt; if (P.speed > 2.2 && d < 10 && !P.inside) { e.st = 1; e.t = 4; }
      if (e.st === 1) { _a.copy(e.p).sub(P.pos).setLength(3.4); if (e.t < 0) e.st = 0; } else if (d < 16 && P.speed < 1.2 && !P.inside) { toward(e, P.pos, d > 1.7 ? 1.3 : -.3); _a.x += Math.cos(P.t * .8) * .35; _a.y += Math.sin(P.t * 1.1) * .25; } else toward(e, G.goal, e.s.sp);
      steer(e, _a, 1.6, dt); e.am = .05 + e.v.length() * .012; e.rate = 3 + e.v.length() * 2;
    },
    crab(e, dt, P) { // sitzt als Kristall getarnt da und rennt erst im letzten Moment seitwärts davon
      const d = e.p.distanceTo(P.pos); e.t -= dt; if (e.st === 0 && d < 3.4 && !P.inside && P.speed > .5) { e.st = 1; e.t = rr(1.6, 2.8); _a.copy(e.p).sub(P.pos); _a.y = 0; _a.setLength(3.2); e.v.copy(_a); }
      if (e.st === 1) { const x = e.p.x + e.v.x * dt, z = e.p.z + e.v.z * dt, y = cave.floor(x, e.p.y + 1.2, z); if (y === null || Math.abs(y - e.p.y) > 1) { const c = e.v.x; e.v.x = -e.v.z; e.v.z = c; } else e.p.set(x, damp(e.p.y, y, 14, dt), z); e.am = 1; e.rate = 14; if (e.t < 0) { e.st = 0; e.v.multiplyScalar(.004); } } else { e.am = 0; e.rate = 0; } e.gl = .8 + .2 * Math.sin(P.t + e.i);
    },
    guard(e, dt, P, G) { // zieht seine Runde, reagiert auf Licht und Lärm
      const d = e.p.distanceTo(P.pos), out = P.inside && !P.ride, R1 = cave.route; e.t -= dt; e.cool = (e.cool || 0) - dt; e.wp = (e.wp || 0) % R1.length;
      if (P.pulse && d < 30) { e.st = 2; e.t = 11; e.cool = 25; }
      const alarmed = !out && P.zone === 3 && d < 27 && (P.lamp || P.speed > (P.ride ? 3.4 : 2.4)); e.mad = clamp((e.mad || 0) + (alarmed ? dt * .55 : -dt * .4), 0, 1);
      if (e.st === 0) { const w = R1[e.wp]; _c.set(...w); if (e.p.distanceTo(_c) < 6) e.wp++; toward(e, _c, e.s.sp); if (e.mad > .35 && d < 27 && !out) { _b.copy(P.pos).sub(e.p).normalize().multiplyScalar(1.6); _a.add(_b); } if (e.mad >= 1 && e.cool < 0) { e.st = 1; e.t = 5; F.onCharge && F.onCharge(e, P); } }
      else if (e.st === 1) { toward(e, P.pos, 8.2); if (d < (P.ride ? 5 : 3)) { F.onBite && F.onBite(e, 34, P); e.st = 2; e.t = 7; e.cool = 16; e.mad = 0; } if (e.t < 0 || out) { e.st = 0; e.cool = 8; e.mad = 0; } }
      else { _c.set(...R1[e.wp]); toward(e, _c, 5); if (e.p.distanceTo(_c) < 6) e.wp++; if (e.t < 0) e.st = 0; }
      steer(e, _a, e.st === 1 ? 3 : 1, dt); e.gl = .8 + e.mad * 1.4; e.am = .09 + e.v.length() * .008; e.rate = 1.6 + e.v.length() * .8;
    }
  });
  const caveStep = (G, dt, ps, solids) => {
    if (!ps.some(q => q.pos.y < -150 && q.pos.distanceTo(cave.center) < 125)) { G.off = true; for (const e of G.m) if (e.p.y > -450) e.p.y = -500; return; }
    const H = hallOf(G);
    if (G.off) { G.off = false; G.mode = 0; G.t = 0; cave.point(H, 3, G.home); G.goal.copy(G.home); if (G.k === 'krabbe') { const y = cave.floor(G.home.x, G.home.y, G.home.z); if (y !== null) G.home.y = y; } if (G.k === 'waechter') G.home.set(...cave.route[4]); for (const e of G.m) { e.p.copy(G.home); if (G.s.n > 1) e.p.add(_a.set(rr(-1.5, 1.5), rr(-1, 1), rr(-1.5, 1.5))); e.v.set(rr(-1, 1), 0, rr(-1, 1)); if (G.k === 'krabbe') e.v.multiplyScalar(.01); e.st = 0; e.t = rr(0, 5); e.mad = 0; e.wp = 5; e.gl = 1; } }
    if ((G.t -= dt) < 0) { G.t = rr(6, 13); cave.point(H, G.k === 'spiegel' ? 4 : 2.5, G.goal); }
    for (const e of G.m) { const P = near(ps, e.p); e.P = P; BEH[G.s.beh](e, dt, P, G); if (G.k !== 'krabbe') F.move(e, dt, solids); }
  };

  F.BEH = BEH;
  const near = (ps, p) => { let b = ps[0], bd = 1e9; for (const q of ps) { const d = q.pos.distanceToSquared(p) + (q.inside ? 900 : 0); if (d < bd) { bd = d; b = q; } } return b; }; F.near = near;
  const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  // Ein Bewegungsschritt mit Hindernissen: Boden, Oberfläche, Module und Felsen
  F.move = (e, dt, solids) => {
    if (e.s.zone === 3) { const r = e.k === 'waechter' ? 2.2 : .5, d = cave.d(e.p.x + e.v.x * .4, e.p.y + e.v.y * .4, e.p.z + e.v.z * .4); if (d < r + 1.6) { cave.grad(e.p, _d); e.v.addScaledVector(_d, (r + 1.6 - d) * (e.L > 5 ? .12 : .5)); } e.p.addScaledVector(e.v, dt); if (cave.d(e.p.x, e.p.y, e.p.z) < r * .6) e.p.addScaledVector(cave.grad(e.p, _d), Math.min(.5, r - cave.d(e.p.x, e.p.y, e.p.z))); e.ph += e.rate * dt; return; }
    const h = W.height(e.p.x + e.v.x * .5, e.p.z + e.v.z * .5), mn = e.s.beh === 'ray' ? .03 : Math.max(.35, e.L * .25);
    if (e.p.y < h + mn) { e.v.y = Math.max(e.v.y, (h + mn - e.p.y) * 3); } if (e.p.y > -.7 && e.v.y > 0) e.v.y = 0;
    for (const o of solids) { const dx = e.p.x - o.x, dy = e.p.y - o.y, dz = e.p.z - o.z, r = o.r + .5 + Math.min(e.L * .3, 3), d2 = dx * dx + dy * dy + dz * dz; if (d2 < r * r) { const l = Math.sqrt(d2) || 1, k = (r - l) * 4; e.v.x += dx / l * k; e.v.y += dy / l * k * .6; e.v.z += dz / l * k; } }
    e.p.addScaledVector(e.v, dt); e.ph += e.rate * dt;
  };
  // Wer weit weg taucht, soll auch Tiere sehen: abgelegene Gruppen ziehen dorthin um
  let shareT = 0; const share = ps => { for (const P of ps) { if (P.inside) continue; for (const k in SP) { const s = SP[k]; if (s.zone !== P.zone || k === 'riese' || s.zone === 3) continue; const gs = F.groups.filter(q => q.k === k); if (gs.some(q => !q.off && flat(q.home, P.pos) < 105)) continue; const G = gs.find(q => q.off || ps.every(q2 => flat(q.home, q2.pos) > 64)); if (G) spawn(G, P.pos); } } };

  // Verhalten aller Tiere. ps: Wahrnehmung jedes Tauchers {id, pos, dir, speed, lamp, inside, day, hp, t, frame, pulse, blink, zone}
  F.think = (dt, ps, solids) => {
    F.seen = ps.length > 1 ? ps : null; if (F.seen && (shareT -= dt) < 0) { shareT = 4; share(ps); }
    for (const G of F.groups) {
      if (G.s.zone === 3) { caveStep(G, dt, ps, solids); continue; }
      const e0 = G.m[0], b = G.s.beh; let P = near(ps, G.off ? ps[0].pos : G.s.n > 1 ? G.home : e0.p);
      // Angreifer bleiben an der Person dran, die sie sich ausgesucht haben
      if (F.seen) { if (b === 'hunter' && (e0.st === 1 || e0.st === 2) || b === 'angler' && e0.st === 1) { const q = ps.find(q2 => q2.id === G.pid); if (q && !q.inside && q.pos.distanceTo(e0.p) < 44) P = q; } if (b === 'giant' && P.zone !== 2) P = ps.find(q => q.zone === 2 && !q.inside) || P; if (G.off) P = ps[R() * ps.length | 0]; } G.pid = P.id;
      const d = G.off ? 999 : flat(G.home, P.pos);
      if (G.k === 'riese') { if (e0.p.y < -400 || (e0.p.distanceTo(P.pos) > 190 && P.zone === 2)) spawn(G, P.pos); }
      else if (d > 118) { G.re = (G.re || 0) - dt; if (G.re < 0) { G.re = rr(.5, 1.5); spawn(G, P.pos, !F.started); } }
      if (G.off) { for (const e of G.m) if (e.p.y > -450) e.p.y = -500; continue; }
      // Gruppen ziehen langsam in die Nähe des Tauchers, bleiben aber in ihrer Zone
      if (G.k !== 'riese' && d > 24 && d < 118) { const u = dt * 1.6 / d, x = G.home.x + (P.pos.x - G.home.x) * u, z = G.home.z + (P.pos.z - G.home.z) * u; if (W.zoneId(x, z) === G.s.zone) { G.home.x = x; G.home.z = z; G.home.y = clamp(G.home.y, Math.min(W.height(x, z) + G.s.h[0], -2), Math.min(W.height(x, z) + G.s.h[1], -1.6)); } }
      if (G.k !== 'riese') wander(G, G.s, b === 'school' ? 22 : 16, dt);
      if (G.k === 'silber') { const hu = F.groups.some(q => q.k === 'jaeger' && !q.off && q.m[0].p.distanceTo(G.goal) < 24); G.mode = hu || (P.t / 40 + G.m[0].i) % 2 > 1.4 ? 1 : 0; }
      for (const e of G.m) { e.P = F.seen && b !== 'school' && G.s.n > 1 ? near(ps, e.p) : P; BEH[b](e, dt, e.P, G); F.move(e, dt, solids); }
    }
    F.started = true;
  };
  // Übergibt Lage und Leuchten aller Tiere an die Grafik. eye: Kamera, day: Tageslicht
  F.draw = (dt, eye, day) => {
    for (const k in SP) {
      const s = SP[k], ar = s.mesh.instanceMatrix.array, fa = s.iF.array; let vis = false;
      for (const G of F.groups) if (G.k === k) for (const e of G.m) {
        const T = e.P ? e.P.pos : eye; if (e.p.distanceToSquared(eye) < 22500) vis = true;
        _a.copy(e.v); if (e.back) _a.negate(); if (e.sees && s.beh !== 'eel') _a.copy(T).sub(e.p); if (e.k === 'laterne' && e.st === 0 && e.p.distanceTo(T) < 14) _a.copy(T).sub(e.p);
        if (s.beh === 'crab') _a.set(-e.v.z, 0, e.v.x); if (e.upright) _a.set(Math.sin(e.i), 0, Math.cos(e.i)); else if (e.vert) _a.set(Math.sin(e.i * 2) * .12, 1, Math.cos(e.i * 2) * .12); else { const hl = Math.hypot(_a.x, _a.z); if (e.s.beh !== 'eel') _a.y = clamp(_a.y, -hl * .7 - .02, hl * .7 + .02); }
        if (_a.lengthSq() > 1e-5) { _a.normalize(); e.f.lerp(_a, 1 - Math.exp(-(e.L > 10 ? .8 : 5) * dt)).normalize(); }
        _b.crossVectors(e.vert ? _d.set(1, 0, 0) : UP, e.f).normalize(); _c.crossVectors(e.f, _b);
        const L = e.L, w = L * e.puff, o = e.i * 16, f = e.f;
        ar[o] = _b.x * w; ar[o + 1] = _b.y * w; ar[o + 2] = _b.z * w; ar[o + 4] = _c.x * w; ar[o + 5] = _c.y * w; ar[o + 6] = _c.z * w; ar[o + 8] = f.x * L * Math.min(e.puff, 1.25); ar[o + 9] = f.y * L * Math.min(e.puff, 1.25); ar[o + 10] = f.z * L * Math.min(e.puff, 1.25); ar[o + 12] = e.p.x; ar[o + 13] = e.p.y; ar[o + 14] = e.p.z; ar[o + 15] = 1;
        fa.set([e.ph, e.am, e.gl, e.ti], e.i * 4);
        if (s.glow && e.p.y > -400) A.addGlow(e.p.x, e.p.y, e.p.z, s.glow, L * s.gs * 4, s.gk * e.gl * (s.zone === 1 ? 1 - day * .85 : 1));
        if (k === 'waechter' && e.p.y > -400) [-1, 1].forEach(sd => A.addGlow(e.p.x + (f.x * .41 + _b.x * .11 * sd + _c.x * .045) * L, e.p.y + (f.y * .41 + _b.y * .11 * sd + _c.y * .045) * L, e.p.z + (f.z * .41 + _b.z * .11 * sd + _c.z * .045) * L, [1, lerp(.7, .12, e.mad || (e.st === 1 ? 1 : 0)), .15], 1.3, e.gl * .7));
        if (k === 'laterne' && e.p.y > -400) A.addGlow(e.p.x + f.x * L * .73 + _c.x * L * .35, e.p.y + f.y * L * .73 + _c.y * L * .35, e.p.z + f.z * L * .73 + _c.z * L * .35, [.45, 1, .75], 1.3, .95 * e.gl);
        if (k === 'riese' && e.gl > .05 && vis) for (let i = 0; i < 9; i++)[-1, 1].forEach(sd => { const z = .42 - i * .085, hw = .068 * Math.sin(clamp((.5 - z) * 2.4 + .25, 0, 1.57)) * clamp((z + .5) / .6), y = Math.sin(e.ph + z * 4.2) * e.am * (.1 + .9 * Math.pow(clamp(.5 - z), 1.4)); A.addGlow(e.p.x + (f.x * z + _b.x * hw * sd + _c.x * y) * L, e.p.y + (f.y * z + _b.y * hw * sd + _c.y * y) * L, e.p.z + (f.z * z + _b.z * hw * sd + _c.z * y) * L, [.2, .85, .95], 3.4, .5 * e.gl); });
      }
      s.mesh.visible = vis; if (vis) { s.mesh.instanceMatrix.needsUpdate = true; s.iF.needsUpdate = true; }
    }
  };
  F.reset = () => { F.started = false; for (const G of F.groups) { G.home.set(0, -500, 0); G.off = true; G.re = 0; for (const e of G.m) { e.p.set(0, -500, 0); e.st = 0; e.calm = 0; e.cool = 0; } } };
}
