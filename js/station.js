// station.js – Module zum Zusammenstecken, innen begehbar
'use strict';
{
  const { clamp, lerp, smooth, C, mixC, V, GB } = TS, W = TS.world;
  const S = TS.station = { CELL: 7, mods: [], bases: [], solids: [] };
  const DIR = S.DIR = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // N O S W, Bit i
  const HULL = 0xdfe3dc, HULL2 = 0xaab4b2, DARK = 0x333c42, FLOOR = 0x4a5458, ORANGE = 0xf0590c, WARM = 0xffe2b0;
  const PI = Math.PI;

  // Wandprofil, Paare [außen r,y | innen r,y]; Reihen, die Fenster oder Tür werden, per open(seg,row)
  const shell = (g, gl, prof, seg, open, col) => {
    const n = prof.length - 1, pt = (r, y, a) => [Math.sin(a) * r, y, -Math.cos(a) * r];
    const O = (i, j) => pt(prof[j][0], prof[j][1], i / seg * PI * 2), I = (i, j) => pt(prof[j][2], prof[j][3], i / seg * PI * 2);
    const nO = (i, j) => { const a = i / seg * PI * 2, p = prof[Math.max(0, j - 1)], q = prof[Math.min(n, j + 1)], dr = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dr, dy) || 1; return [Math.sin(a) * dy / l, -dr / l, -Math.cos(a) * dy / l]; };
    const neg = v => [-v[0], -v[1], -v[2]];
    const st = (i, j) => j < 0 || j >= n ? 2 : open((i % seg + seg) % seg, j); // 0 Wand, 1 Glas, 2 offen
    for (let i = 0; i < seg; i++) for (let j = 0; j < n; j++) {
      const k = st(i, j);
      if (k === 0) {
        const cc = col(i, j);
        g.quad(O(i, j), O(i, j + 1), O(i + 1, j + 1), O(i + 1, j), { n: [nO(i, j), nO(i, j + 1), nO(i + 1, j + 1), nO(i + 1, j)], c: cc[0], e: cc[2] || 0 });
        g.quad(I(i, j), I(i + 1, j), I(i + 1, j + 1), I(i, j + 1), { n: [neg(nO(i, j)), neg(nO(i + 1, j)), neg(nO(i + 1, j + 1)), neg(nO(i, j + 1))], c: cc[1], s: 1, e: cc[3] || 0 });
      } else {
        const fr = { c: C(DARK), s: 0 };
        if (st(i - 1, j) === 0) g.quad(O(i, j), I(i, j), I(i, j + 1), O(i, j + 1), fr);
        if (st(i + 1, j) === 0) g.quad(I(i + 1, j), O(i + 1, j), O(i + 1, j + 1), I(i + 1, j + 1), fr);
        if (j > 0 && st(i, j - 1) === 0) g.quad(O(i, j), O(i + 1, j), I(i + 1, j), I(i, j), fr);
        if (j < n - 1 && st(i, j + 1) === 0) g.quad(I(i, j + 1), I(i + 1, j + 1), O(i + 1, j + 1), O(i, j + 1), fr);
        if (k === 1) gl.quad(O(i, j), O(i, j + 1), O(i + 1, j + 1), O(i + 1, j), { n: [nO(i, j), nO(i, j + 1), nO(i + 1, j + 1), nO(i + 1, j)] });
      }
    }
  };
  // Tunnelstück entlang -z von a bis b; glass(k) = Querschnittsfeld verglast?
  const SEC = (() => { const p = [[1.18, 0]]; for (let i = 0; i <= 10; i++) { const a = -.32 + i / 10 * (PI + .64); p.push([Math.cos(a) * 1.32, 1.08 + Math.sin(a) * 1.3]); } p.push([-1.18, 0]); return p; })();
  const tunnel = (g, gl, dir, a, b, glass, caps) => {
    const an = dir * PI / 2, c = Math.cos(an), s = Math.sin(an), T = (x, y, z) => [x * c + z * s, y, x * s - z * c]; // z = Strecke nach außen
    const out = p => { const dx = p[0], dy = p[1] - 1.05, l = Math.hypot(dx, dy); return [p[0] + dx / l * .14, p[1] + dy / l * .14]; };
    const nn = p => { const dx = p[0], dy = p[1] - 1.05, l = Math.hypot(dx, dy); return T(dx / l, dy / l, 0); };
    const n = Math.max(1, Math.round((b - a) / .9)), M = SEC.length - 1;
    for (let i = 0; i < n; i++) {
      const z0 = lerp(a, b, i / n), z1 = lerp(a, b, (i + 1) / n);
      for (let k = 0; k < M; k++) {
        const p = SEC[k], q = SEC[k + 1], po = out(p), qo = out(q), gls = glass && glass(k);
        if (gls) gl.quad(T(...po, z0), T(...qo, z0), T(...qo, z1), T(...po, z1), { n: [nn(p), nn(q), nn(q), nn(p)] });
        else { g.quad(T(...po, z0), T(...qo, z0), T(...qo, z1), T(...po, z1), { n: [nn(p), nn(q), nn(q), nn(p)], c: k === 0 || k === M - 1 ? HULL2 : HULL }); const m = v => v.map(x => -x); g.quad(T(...p, z1), T(...q, z1), T(...q, z0), T(...p, z0), { n: [m(nn(p)), m(nn(q)), m(nn(q)), m(nn(p))], c: k === 0 || k === M - 1 ? 0x5a656a : 0xc8cfca, s: 1 }); }
      }
      g.quad(T(-1.18, 0, z0), T(1.18, 0, z0), T(1.18, 0, z1), T(-1.18, 0, z1), { c: FLOOR, s: 1, n: [[0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]] });
      g.quad(T(1.3, -.14, z0), T(-1.3, -.14, z0), T(-1.3, -.14, z1), T(1.3, -.14, z1), { c: HULL2, n: [[0, -1, 0], [0, -1, 0], [0, -1, 0], [0, -1, 0]] });[-1, 1].forEach(sd => g.quad(T(sd * .93, .012, z0), T(sd * .99, .012, z0), T(sd * .99, .012, z1), T(sd * .93, .012, z1), { c: ORANGE, e: .55, s: 1, n: [[0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]] }));
    }
    // Spanten
    const ring = (z, w, col, ex) => { for (let k = 0; k < M; k++) { const po = out(SEC[k]), qo = out(SEC[k + 1]), f = 1 + ex, u = [po[0] * f, 1.05 + (po[1] - 1.05) * f], v = [qo[0] * f, 1.05 + (qo[1] - 1.05) * f], ui = [SEC[k][0] * .97, 1.05 + (SEC[k][1] - 1.05) * .97], vi = [SEC[k + 1][0] * .97, 1.05 + (SEC[k + 1][1] - 1.05) * .97]; g.quad(T(...u, z - w), T(...v, z - w), T(...v, z + w), T(...u, z + w), { c: col }); g.quad(T(...ui, z + w), T(...vi, z + w), T(...vi, z - w), T(...ui, z - w), { c: DARK, s: 1 }); g.quad(T(...u, z - w), T(...ui, z - w), T(...vi, z - w), T(...v, z - w), { c: col }); g.quad(T(...ui, z + w), T(...u, z + w), T(...v, z + w), T(...vi, z + w), { c: col }); } };
    ring(b - .07, .07, ORANGE, .05); if (glass) for (let z = b - 1.75; z > a + .5; z -= 1.75) ring(z, .05, HULL, .03);
    if (caps) { // Schott mit Bullauge
      const z = b - .1; for (let k = 0; k < M; k++) { const p = SEC[k], q = SEC[k + 1], R = p2 => { const dx = p2[0], dy = p2[1] - 1.15, l = Math.hypot(dx, dy); return [dx / l * .62, 1.15 + dy / l * .62]; }, r = R(p), t = R(q); g.quad(T(...p, z), T(...q, z), T(...t, z), T(...r, z), { c: 0xb8c0bc, s: 1, n: Array(4).fill(T(0, 0, -1)) }); g.quad(T(...q, z + .08), T(...p, z + .08), T(...r, z + .08), T(...t, z + .08), { c: HULL2, n: Array(4).fill(T(0, 0, 1)) }); g.quad(T(...r, z), T(...t, z), T(...t, z + .08), T(...r, z + .08), { c: ORANGE }); }
      const r = [[-.62, .53], [.62, .53], [.62, 1.77], [-.62, 1.77]]; g.quad(T(-1.18, 0, z), T(1.18, 0, z), T(.5, .8, z), T(-.5, .8, z), { c: 0xb8c0bc, s: 1, n: Array(4).fill(T(0, 0, -1)) }); g.quad(T(1.18, 0, z + .08), T(-1.18, 0, z + .08), T(-.5, .8, z + .08), T(.5, .8, z + .08), { c: HULL2, n: Array(4).fill(T(0, 0, 1)) }); gl.quad(...r.map(q => T(q[0], q[1], z + .04)));
    }
  };

  const disc = (g, r, y, c, up, seg = 32, r0 = 0, e = 0, s = 1) => { for (let i = 0; i < seg; i++) { const a = i / seg * PI * 2, b = (i + 1) / seg * PI * 2, p = (rr, q) => [Math.sin(q) * rr, y, -Math.cos(q) * rr], n = Array(4).fill([0, up ? 1 : -1, 0]); if (up) g.quad(p(r0, a), p(r0, b), p(r, b), p(r, a), { c, n, e, s }); else g.quad(p(r0, b), p(r0, a), p(r, a), p(r, b), { c, n, e, s: 0 }); } };
  // Umlaufender Ring mit Lücken an den Türen
  const ringArc = (g, mask, r, y, rad, c, e, s) => { for (let d = 0; d < 4; d++) { const a0 = d * PI / 2 + (mask >> d & 1 ? .44 : 0), a1 = (d + 1) * PI / 2 - (mask >> (d + 1) % 4 & 1 ? .44 : 0), p = []; for (let i = 0; i <= 8; i++) { const a = lerp(a0, a1, i / 8); p.push([Math.sin(a) * r, y, -Math.cos(a) * r]); } g.tube(p, rad, 10, 6, { c, e, s }); } };
  const ROOM = 2.9; S.ROOM = ROOM;
  // Räume: gemeinsame Hülle mit Türöffnungen in Richtung verbundener Nachbarn
  const room = (g, gl, mask, o = {}) => {
    const seg = 32, dome = o.dome;
    const prof = dome ? [[2.75, -.35, 2.75, -.05], [3.08, 0, 2.92, 0], [3.14, .5, 2.98, .5], [3.16, .62, 2.99, .62], [3.3, 1.5, 3.15, 1.5], [3.1, 2.4, 2.96, 2.4], [2.55, 3.25, 2.43, 3.2], [1.6, 3.9, 1.5, 3.82], [.55, 4.2, .5, 4.1], [.01, 4.28, .01, 4.16]]
      : [[2.75, -.35, 2.75, -.05], [3.08, 0, 2.92, 0], [3.16, .55, 2.99, .55], [3.2, .8, 3.02, .8], [3.2, 1.75, 3.02, 1.75], [3.14, 2.15, 2.95, 2.12], [2.85, 2.75, 2.66, 2.62], [2.1, 3.15, 1.95, 2.95], [1.0, 3.35, .95, 3.1], [.01, 3.4, .01, 3.14]];
    const door = i => { for (let d = 0; d < 4; d++) if (mask >> d & 1) { const k = (i - d * 8 + 32) % 32; if (k < 2 || k > 29) return true; } return false; };
    const port = i => { const k = (i + 2) % 8; return k < 4; };
    shell(g, gl, prof, seg, (i, j) => {
      if (j >= 1 && j <= 4 && door(i)) return 2;
      if (dome) return j >= 3 && j <= 7 && (i % 4 !== 3 || j > 90) ? 1 : 0;
      if (o.roof && j >= 5 && j <= 7 && i % 4 !== 3) return 1;
      if (o.windows !== false && j === 3 && port(i) && (i % 8 !== 9)) return 1;
      return 0;
    }, (i, j) => [j === 2 || (j === 5 && !dome) ? C(o.stripe || ORANGE) : j < 1 ? C(HULL2) : j > 6 ? C(HULL2) : C(HULL), j === 2 ? C(0x7c878a) : j < 2 ? C(0x5a656a) : C(o.inner || 0xced4ce), 0, 0]);
    // Innenausbau: Rippen, Farbband, Leitungen
    for (let k = 0; k < 4; k++) for (const o2 of [-3, 3]) { const i = k * 8 + 4 + o2, a = i / 32 * PI * 2, q = (r, y) => [Math.sin(a) * r, y, -Math.cos(a) * r]; if (!dome) { g.tube([q(2.93, 0), q(2.98, .8), q(2.98, 1.8), q(2.86, 2.25), q(2.5, 2.68), q(1.85, 2.93)], .045, 9, 5, { c: 0x6f7c80, s: 1 }); } }
    if (!dome) for (let k = 0; k < 4; k++) { const a0 = k * PI / 2 + .42, arc = (r, y, rad, c, e) => g.tube([0, .25, .5, .75, 1].map(t => { const a = a0 + t * (PI / 2 - .84); return [Math.sin(a) * r, y, -Math.cos(a) * r]; }), rad, 8, 5, { c, e, s: 1 }); arc(2.9, 2.02, .05, o.stripe || ORANGE, .25); arc(2.72, 2.42, .028, 0x8a9496); arc(2.64, 2.5, .022, 0xc8cfca); }
    disc(g, 2.95, 0, C(FLOOR), true, 32, o.hole || 0); disc(g, 2.8, -.35, C(HULL2), false, 32, o.hole || 0); disc(g, 2.62, .012, C(ORANGE), true, 48, 2.56, .5);
    if (!dome) { g.torus(1.7, .06, 6, 40, { at: [0, 2.93, 0], rot: [PI / 2, 0, 0], c: WARM, e: 1.7, s: 1 }); }
    else ringArc(g, mask, 2.9, .66, .035, WARM, 1.3, 1);
    for (let d = 0; d < 4; d++) if (mask >> d & 1) tunnel(g, gl, d, 2.9, S.CELL / 2, null, false);
    // Außenring und Positionslichter
    ringArc(g, mask, 3.17, dome ? .58 : .67, .07, DARK, 0, 0); for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2; g.ball(.07, 6, { at: [Math.sin(a) * 3.22, .3, Math.cos(a) * 3.22], c: ORANGE, e: 1.8 }); }
  };
  const legs = (g, depths, r) => { for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2, x = Math.sin(a) * r, z = Math.cos(a) * r, h = Math.max(.3, depths[i]); g.cyl(.11, .13, h, 8, { at: [x, -h / 2 - .2, z], c: 0x6d787a }); g.cyl(.4, .5, .16, 10, { at: [x, -h - .1, z], c: DARK }); g.tube([[x * .4, -.3, z * .4], [x * .75, -Math.min(h, 1.6) * .55, z * .75], [x, -Math.min(h, 1.6), z]], .05, 4, 5, { c: 0x6d787a }); } };
  // Wandmöbel stehen auf den Diagonalen, damit die vier Türen frei bleiben
  const diag = (k, r) => { const a = PI / 4 + k * PI / 2; return [Math.sin(a) * r, 0, -Math.cos(a) * r, -a]; };
  const inG = (g, k, r, fn) => { const [x, , z, ry] = diag(k, r); const m = new THREE.Matrix4().makeRotationY(ry); m.setPosition(x, 0, z); g.base = m; fn(); g.base = new THREE.Matrix4(); }; // lokal: -z zeigt zur Wand
  const consoleDesk = (g, col = 0x2fb8c8) => { g.box(1.3, .85, .5, { at: [0, .42, -.05], c: 0x8a9496, s: 1 }); g.box(1.36, .07, .6, { at: [0, .88, 0], c: DARK, s: 1 }); g.box(1.2, .62, .05, { at: [0, 1.38, -.2], rot: [-.15, 0, 0], c: DARK, s: 1 }); g.box(1.1, .52, .02, { at: [0, 1.38, -.165], rot: [-.15, 0, 0], c: mixC(C(col), C(0x06222c), .88), e: .8, s: 1 }); screenLines(g, col); for (let i = 0; i < 7; i++) g.box(.08, .03, .08, { at: [-.45 + i * .15, .93, .12], c: i % 3 ? 0xd8dcd6 : ORANGE, e: i % 3 ? .1 : .8, s: 1 }); };
  // Bildschirm mit Messkurve
  const screenLines = (g, col) => { for (let i = 0; i < 16; i++) { const h = .05 + .3 * Math.abs(Math.sin(i * .9) * Math.cos(i * .37)); g.box(.035, h, .01, { at: [-.46 + i * .061, 1.2 + h / 2, -.15 + (1.2 + h / 2 - 1.38) * -.15 + .004], rot: [-.15, 0, 0], c: col, e: 1.5, s: 1 }); } };
  const locker = g => { for (let i = -1; i < 1; i++) { g.box(.58, 1.7, .4, { at: [.3 + i * .6, .88, -.08], c: 0xb9c1bd, s: 1 }); g.box(.5, .05, .03, { at: [.3 + i * .6, 1.4, .13], c: DARK, s: 1 }); g.box(.05, .22, .05, { at: [.48 + i * .6, .9, .14], c: ORANGE, s: 1 }); } };

  const BUILD = {
    kapsel(g, gl, mask) {
      room(g, gl, mask, {});
      inG(g, 0, 2.35, () => consoleDesk(g, 0xff9a3a)); inG(g, 1, 2.3, () => locker(g));
      inG(g, 2, 2.05, () => { g.box(1.7, .4, .75, { at: [0, .3, 0], c: 0x707c80, s: 1 }); g.box(1.66, .16, .7, { at: [0, .56, 0], c: ORANGE, s: 1 }); g.box(.4, .14, .5, { at: [-.6, .7, 0], c: 0xf0ede2, s: 1 }); });
      inG(g, 3, 2.3, () => { for (let i = -1; i < 2; i++) { g.cyl(.17, .17, 1.2, 12, { at: [i * .4, .75, -.05], c: i ? 0xe8ece6 : ORANGE, s: 1 }); g.ball(.17, 10, { at: [i * .4, 1.35, -.05], sc: [1, .6, 1], c: 0x8a9496, s: 1 }); } });
      disc(g, .72, .02, C(ORANGE), true, 28, .62, .8); disc(g, .62, .015, C(0x20282c), true, 28);
      g.cyl(.05, .07, 1.5, 8, { at: [.9, 4.0, .5], c: HULL2 }); g.ball(.16, 10, { at: [.9, 4.8, .5], c: ORANGE, e: 2.2 }); g.cyl(.9, 1.1, .3, 20, { at: [0, 3.5, 0], c: ORANGE });[-1, 1].forEach(s => { g.cyl(.42, .42, 2.3, 14, { at: [s * 2.3, -.35, 2.3], rot: [PI / 2, 0, s * PI / 4], c: 0xf0ede2 }); });
    },
    gang(g, gl, mask) {
      const v = m => (m & ~5) === 0, h = m => (m & ~10) === 0;
      const glass = k => k >= 2 && k <= 9;
      if (v(mask) || h(mask)) { // gerade Röhre, offene Enden bekommen ein Schott
        const ds = (mask & 10) ? [1, 3] : [0, 2]; ds.forEach(d => tunnel(g, gl, d, 0, S.CELL / 2, glass, !(mask >> d & 1)));
      } else { // Knoten
        const p = [[1.6, -.3, 1.6, -.05], [1.82, 0, 1.68, 0], [1.88, .7, 1.74, .7], [1.88, 1.9, 1.74, 1.9], [1.7, 2.35, 1.58, 2.3], [1.2, 2.7, 1.1, 2.6], [.01, 2.85, .01, 2.72]];
        const door = i => { for (let d = 0; d < 4; d++) if (mask >> d & 1) { const k = (i - d * 6 + 24) % 24; if (k < 3 || k > 20) return true; } return false; };
        shell(g, gl, p, 24, (i, j) => j >= 1 && j <= 3 && door(i) ? 2 : j === 2 || j === 4 ? (i % 6 === 3 ? 0 : 1) : 0, (i, j) => [C(j === 1 ? ORANGE : HULL), C(0xc8cfca)]);
        disc(g, 1.72, 0, C(FLOOR), true, 24); disc(g, 1.62, -.3, C(HULL2), false, 24); g.torus(.62, .04, 6, 24, { at: [0, 2.6, 0], rot: [PI / 2, 0, 0], c: WARM, e: 1.7, s: 1 });
        for (let d = 0; d < 4; d++) if (mask >> d & 1) tunnel(g, gl, d, 1.35, S.CELL / 2, glass, false);
      }
    },
    schleuse(g, gl, mask) {
      room(g, gl, mask, { hole: 1.05 }); g.torus(1.08, .09, 8, 36, { at: [0, .05, 0], rot: [PI / 2, 0, 0], c: ORANGE, e: .5, s: 1 });
      for (let i = 0; i < 28; i++) { const a = i / 28 * PI * 2, b = (i + 1) / 28 * PI * 2, p = (q, y) => [Math.sin(q) * 1.05, y, -Math.cos(q) * 1.05]; g.quad(p(a, 0), p(b, 0), p(b, -.9), p(a, -.9), { c: HULL2 }); g.quad(p(b, 0), p(a, 0), p(a, -.9), p(b, -.9), { c: HULL }); }
      disc(gl, 1.04, -.12, C(0xffffff), true, 28); g.torus(1.05, .07, 6, 30, { at: [0, -.9, 0], rot: [PI / 2, 0, 0], c: WARM, e: 1.6 });
      inG(g, 0, 2.3, () => locker(g)); inG(g, 2, 2.3, () => { for (let i = -1; i < 2; i++) { g.box(.36, 1.1, .2, { at: [i * .48, 1, -.05], c: i ? 0x24404c : 0x8a3a10, s: 1 }); g.ball(.17, 10, { at: [i * .48, 1.72, 0], c: 0xe0e4dc, s: 1 }); g.ball(.12, 8, { at: [i * .48, 1.72, .08], c: 0x103040, e: .3, s: 1 }); } });
      [[1], [3]].forEach(([k]) => inG(g, k, 2.45, () => { g.tube([[-.5, .1, 0], [-.5, 1.4, -.05], [0, 1.9, -.1], [.5, 1.4, -.05], [.5, .1, 0]], .05, 16, 6, { c: ORANGE, s: 1 }); }));
    },
    labor(g, gl, mask) {
      room(g, gl, mask, { stripe: 0x2fb8c8, inner: 0xdfe6e4 });
      inG(g, 0, 2.35, () => consoleDesk(g, 0x36d0e0)); inG(g, 1, 2.35, () => consoleDesk(g, 0xff9a3a));
      inG(g, 2, 2.35, () => { for (let r = 0; r < 3; r++) { g.box(1.5, .04, .36, { at: [0, .55 + r * .5, 0], c: 0x8a9496, s: 1 }); for (let i = 0; i < 5; i++) { g.cyl(.09, .09, .32, 10, { at: [-.6 + i * .3, .74 + r * .5, 0], c: [0x36d0c0, 0xff9a3a, 0x9ad03c, 0xc86ad8, 0x4a8af0][(i + r * 2) % 5], e: .75, s: 1 }); } } });
      inG(g, 3, 2.3, () => { g.box(1.3, .9, .55, { at: [0, .45, 0], c: 0xb9c1bd, s: 1 }); g.cyl(.16, .2, .08, 14, { at: [-.3, .95, .05], c: DARK, s: 1 }); g.cyl(.045, .045, .42, 10, { at: [-.3, 1.2, 0], rot: [.3, 0, 0], c: HULL, s: 1 }); g.ball(.2, 14, { at: [.32, 1.13, .02], c: 0x1a6a78, e: .5, s: 1 }); });
      g.cyl(.62, .75, .8, 24, { at: [0, .4, 0], c: 0x6a767a, s: 1 }); g.cyl(.8, .8, .07, 28, { at: [0, .83, 0], c: DARK, s: 1 }); g.torus(.68, .02, 6, 36, { at: [0, .88, 0], rot: [PI / 2, 0, 0], c: 0x36d0e0, e: 1.6, s: 1 });
      g.cyl(.6, .8, .2, 20, { at: [0, 3.45, 0], c: 0x2fb8c8 }); g.add(new THREE.SphereGeometry(.7, 16, 6, 0, 6.3, 0, 1.2), { at: [1.1, 3.3, 1], rot: [2.6, 0, .3], c: HULL }); g.cyl(.03, .03, .8, 6, { at: [1.1, 3.5, 1], c: DARK });
    },
    gewaechs(g, gl, mask) {
      room(g, gl, mask, { stripe: 0x7aa83a, roof: true });
      for (let k = 0; k < 4; k++) inG(g, k, 2.15, () => { g.box(1.7, .5, .72, { at: [0, .25, 0], c: 0x8a9496, s: 1 }); g.box(1.58, .06, .6, { at: [0, .5, 0], c: 0x3a2a1c, s: 1 }); g.box(1.5, .05, .12, { at: [0, 2.05, .0], c: 0xffd8c8, e: 1.5, s: 1 }); g.box(.04, 1.6, .04, { at: [-.72, 1.25, -.2], c: DARK, s: 1 }); g.box(.04, 1.6, .04, { at: [.72, 1.25, -.2], c: DARK, s: 1 }); });
      g.cyl(.3, .38, .9, 16, { at: [0, .45, 0], c: 0x4a8aa0, s: 1 }); g.ball(.3, 14, { at: [0, .95, 0], c: 0x9ae0f0, e: .35, s: 1 });
    },
    dock(g, gl, mask) {
      room(g, gl, mask, { stripe: 0xf2b81e }); inG(g, 0, 2.35, () => consoleDesk(g, 0xf2b81e)); inG(g, 2, 2.3, () => locker(g));
      inG(g, 1, 2.3, () => { g.box(1.4, .8, .5, { at: [0, .4, 0], c: 0x6a767a, s: 1 }); g.box(1.46, .07, .58, { at: [0, .83, 0], c: DARK, s: 1 }); g.cyl(.03, .03, .5, 8, { at: [-.4, .9, .05], rot: [0, 0, 1.4], c: 0xc8cfca, s: 1 }); g.torus(.12, .035, 6, 14, { at: [.35, .9, .05], rot: [1.57, 0, 0], c: ORANGE, s: 1 }); });
      inG(g, 3, 2.3, () => { for (let i = -1; i < 2; i++) { g.cyl(.18, .18, 1.1, 14, { at: [i * .45, .62, -.05], c: i ? 0xf2b81e : 0xe8ece6, s: 1 }); g.box(.1, .1, .05, { at: [i * .45, 1, .15], c: 0x8ae04a, e: 1.1, s: 1 }); } });
      // Leiter durch die Dachluke, Haltearme und Kragen für das Boot
      [-.24, .24].forEach(x => g.cyl(.03, .03, 3.3, 8, { at: [x, 1.65, 0], c: 0xd8dcd6, s: 1 })); for (let i = 0; i < 9; i++) g.cyl(.022, .022, .48, 6, { at: [0, .3 + i * .34, 0], rot: [0, 0, PI / 2], c: ORANGE, s: 1 }); g.torus(.55, .06, 6, 26, { at: [0, 3.02, 0], rot: [PI / 2, 0, 0], c: 0xf2b81e, e: .8, s: 1 });
      g.cyl(.7, .95, .8, 22, { at: [0, 3.65, 0], c: DARK }); g.torus(.72, .07, 8, 28, { at: [0, 4.05, 0], rot: [PI / 2, 0, 0], c: WARM, e: 1.5 }); [[-1, -1.3], [1, -1.3], [-1, 1.3], [1, 1.3]].forEach(([s, z]) => { g.tube([[s * 1.5, 3.1, z], [s * 2.25, 3.9, z], [s * 1.95, 5.1, z]], .13, 9, 8, { c: 0xf2b81e }); g.ball(.2, 10, { at: [s * 1.95, 5.15, z], c: DARK }); g.ball(.07, 8, { at: [s * 2.2, 4.0, z], c: 0x8ae04a, e: 2 }); });
    },
    kraft(g, gl, mask) {
      room(g, gl, mask, { stripe: 0xffc23a, inner: 0xa8b0ae });
      g.cyl(.95, 1.05, .4, 28, { at: [0, .2, 0], c: DARK, s: 1 }); g.cyl(.95, .95, .3, 28, { at: [0, 2.75, 0], c: DARK, s: 1 }); g.cyl(.4, .4, 2.3, 20, { at: [0, 1.5, 0], c: ORANGE, e: 1.25, s: 1 }); for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; g.cyl(.05, .05, 2.3, 8, { at: [Math.cos(a) * .82, 1.5, Math.sin(a) * .82], c: 0x9aa4a6, s: 1 }); }
      inG(g, 0, 2.35, () => consoleDesk(g, 0xffc23a)); for (const k of [1, 2, 3]) inG(g, k, 2.35, () => { g.box(1.3, 1.5, .45, { at: [0, .75, 0], c: 0x6a767a, s: 1 }); for (let i = 0; i < 4; i++) g.box(1.05, .06, .03, { at: [0, .4 + i * .28, .24], c: i < 3 ? 0x8ae04a : ORANGE, e: .9, s: 1 }); g.tube([[-.5, 1.5, 0], [-.5, 2.1, -.1], [-.4, 2.5, .3]], .06, 8, 6, { c: ORANGE, s: 1 }); });
      g.cyl(.5, .9, .5, 20, { at: [0, 3.6, 0], c: DARK }); g.cyl(.12, .12, 1.4, 10, { at: [0, 4.4, 0], c: HULL2 });
    },
    kuppel(g, gl, mask) {
      room(g, gl, mask, { dome: true });
      for (let k = 0; k < 4; k++) inG(g, k, 2.1, () => { g.box(1.7, .36, .7, { at: [0, .2, .05], c: 0x7c878a, s: 1 }); g.box(1.66, .12, .66, { at: [0, .43, .05], c: k % 2 ? 0x2c6a7c : ORANGE, s: 1 }); });
      g.cyl(.5, .3, .35, 18, { at: [0, .18, 0], c: 0x8a9496, s: 1 }); for (let i = 0; i < 9; i++) { const a = i * 2.4; g.tube([[0, .3, 0], [Math.cos(a) * .2, .8, Math.sin(a) * .2], [Math.cos(a) * .55, .95 + (i % 3) * .12, Math.sin(a) * .55]], .03, 6, 4, { c: 0x5f9a3a, s: 1 }); }
      g.cyl(.3, .5, .16, 16, { at: [0, 4.28, 0], c: ORANGE });
    }
  };
  S.TYPES = Object.keys(BUILD);
  const rotorGeo = () => { const g = new GB(); for (let i = 0; i < 3; i++) { const a = i / 3 * PI * 2; g.box(1.9, .05, .34, { at: [Math.cos(a) * 1.05, 0, Math.sin(a) * 1.05], rot: [.35, -a, 0], order: 'YXZ', c: i ? HULL : ORANGE }); } g.cyl(.2, .26, .3, 12, { c: DARK }); return g.build(); };
  const plantGeo = () => { const g = new GB(); for (let i = 0; i < 9; i++) { const a = i * 2.4, r = .1 + i * .012; g.add(new THREE.SphereGeometry(.13, 8, 5), { at: [Math.cos(a) * r, .12 + (9 - i) * .014, Math.sin(a) * r], sc: [1, .35, .75], rot: [0, -a, .7], order: 'YXZ', c: mixC(C(0x4f9a34), C(0xb8e060), i / 9), s: 1 }); } g.ball(.09, 8, { at: [0, .2, 0], c: 0xff9a4a, e: .3, s: 1 }); return g.build(); };

  const cache = {};
  S.geo = (t, mask, dep) => { const g = new GB(), gl = new GB(); BUILD[t](g, gl, mask); if (dep) legs(g, dep, t === 'gang' ? .9 : 2.2); return [g.build(), gl.build()]; };
  S.init = scene => {
    S.scene = scene; S.group = new THREE.Group(); scene.add(S.group);
    S.mOn = TS.mat({ HULL: 1 }, { gloss: .35, side: THREE.DoubleSide }); S.mOff = TS.mat({ HULL: 1 }, { gloss: .2, side: THREE.DoubleSide }); S.mOff.uniforms.uPower = { value: .045 }; S.mOn.uniforms.uPower = { value: 1 };
    S.mGlass = TS.glassMat(); S.rotor = rotorGeo(); S.plant = plantGeo();
    S.mGhost = TS.mat({ GHOST: 1 }, { transparent: true, depthWrite: false, side: THREE.DoubleSide }); S.ghost = new THREE.Mesh(new THREE.BufferGeometry(), S.mGhost); S.ghost.visible = false; S.ghost.renderOrder = 12; scene.add(S.ghost);
    // Verlassener Vorposten: dieselben Module ohne Strom
    const l = W.landmarks.vorposten, y = l.y; [['kuppel', 0, 0, 2], ['gang', 7, 0, 10], ['labor', 14, 0, 8], ['gang', 0, 0, 0]].slice(0, 3).forEach(([t, dx, dz, m]) => { const mk = t === 'kuppel' ? 2 : m, [a, b] = S.geo(t, mk, [3, 3, 3, 3]); const o = new THREE.Mesh(a, S.mOff), q = new THREE.Mesh(b, S.mGlass); o.position.set(l.x - 7 + dx, y, l.z + dz); o.rotation.z = -.05; o.position.y -= dx * .05; q.position.copy(o.position); q.rotation.copy(o.rotation); q.renderOrder = 7; scene.add(o, q); W.solids.push({ x: o.position.x, y: y + 1.4, z: o.position.z, r: t === 'gang' ? 2 : 3.6 }); });
  };

  /* ---------- Verwaltung ---------- */
  const at = (b, i, j) => S.mods.find(m => m.b === b && m.i === i && m.j === j);
  S.at = at;
  S.pos = m => { const b = S.bases[m.b]; return [b.x + m.i * S.CELL, b.y, b.z + m.j * S.CELL]; };
  S.mask = m => { let k = 0; DIR.forEach(([a, c], d) => { if (at(m.b, m.i + a, m.j + c)) k |= 1 << d; }); return k; };
  const footing = (x, y, z, r) => [0, 1, 2, 3].map(i => { const a = PI / 4 + i * PI / 2; return y - W.height(x + Math.sin(a) * r, z + Math.cos(a) * r); });
  const drop = m => { if (!m.o) return; m.o.traverse(q => { if (q.isMesh && q.geometry !== S.rotor && q.geometry !== S.plant) q.geometry.dispose(); }); S.group.remove(m.o); m.o = null; };
  const make = m => {
    const k = S.mask(m); if (m.o && m.mask === k) return; drop(m); m.mask = k;
    const [x, y, z] = S.pos(m), [a, b] = S.geo(m.t, k, footing(x, y, z, m.t === 'gang' ? .9 : 2.2));
    const o = m.o = new THREE.Group(); o.position.set(x, y, z); m.mesh = new THREE.Mesh(a, S.mOn); const g = new THREE.Mesh(b, S.mGlass); g.renderOrder = 7; o.add(m.mesh, g);
    if (m.t === 'kraft') { m.rot = new THREE.Mesh(S.rotor, S.mOn); m.rot.position.y = 4.9; o.add(m.rot); }
    if (m.t === 'gewaechs') { m.pl = []; for (let q = 0; q < 4; q++) { const [px, , pz, ry] = diag(q, 2.15); for (let i = -1; i < 2; i++) { const p = new THREE.Mesh(S.plant, S.mOn); p.position.set(px + Math.cos(ry) * i * .5, .52, pz - Math.sin(ry) * i * .5); p.rotation.y = i * 2 + q; o.add(p); m.pl.push(p); } } }
    S.group.add(o);
  };
  S.refresh = () => {
    S.mods.forEach(make);
    S.solids = S.mods.map(m => { const [x, y, z] = S.pos(m); return { x, y: y + 1.3, z, r: m.t === 'gang' ? 2.1 : 3.5, m }; });
    // Bewuchs unter Modulen ausblenden
    for (const k in W.types) for (const o of W.types[k].list) { o.hide = false; for (const s of S.solids) if (Math.hypot(o.x - s.x, o.z - s.z) < s.r + (k === 'kelp' ? .8 : .4) && (k === 'kelp' || o.y + o.s * 1.7 > s.y - 1.8)) { o.hide = true; break; } }
    W.dirty();
  };
  S.clear = () => { S.mods.forEach(drop); S.mods = []; S.bases = []; };
  S.add = (t, b, i, j, d = {}) => { const m = { t, b, i, j, d }; S.mods.push(m); return m; };
  S.remove = m => { drop(m); S.mods = S.mods.filter(q => q !== m); S.mods.forEach(q => { q.mask = -1; }); S.refresh(); };
  // Bliebe die Station zusammenhängend, wenn m fehlt?
  S.canRemove = m => { if (m.t === 'dock' && TS.g.sub && TS.g.sub.dock === m.b && S.mods.filter(q => q.b === m.b && q.t === 'dock').length < 2) return 'Die „Orka“ liegt noch an diesem Dock.'; if (m.t === 'kapsel') return 'Die Kapsel ist dein Zuhause und bleibt stehen.'; const rest = S.mods.filter(q => q !== m && q.b === m.b); if (!rest.length) return ''; if (!rest.some(q => q.t === 'kapsel' || q.t === 'schleuse')) return 'Ohne Schleuse käme niemand mehr hinein.'; const seen = new Set([rest[0]]), st = [rest[0]]; while (st.length) { const q = st.pop(); DIR.forEach(([a, c]) => { const r = rest.find(o => o.i === q.i + a && o.j === q.j + c); if (r && !seen.has(r)) { seen.add(r); st.push(r); } }); } return seen.size === rest.length ? '' : 'Dieses Modul verbindet andere. Baue zuerst die äußeren ab.'; };

  /* ---------- Begehbarkeit ---------- */
  const inMod = (m, x, z, pad) => {
    const [mx, , mz] = S.pos(m), dx = x - mx, dz = z - mz, k = m.mask; const R0 = m.t === 'gang' ? ((k & ~5) && (k & ~10) ? 1.7 : 0) : ROOM; if (R0 && Math.hypot(dx, dz) < R0 - pad - (m.t === 'gang' ? .0 : .05)) { return true; }
    for (let d = 0; d < 4; d++) { const straight = m.t === 'gang' && !R0, axis = (k & 10) ? 1 : 0; if (!(k >> d & 1) && !(straight && d % 2 === axis)) continue; const [a, c] = DIR[d], u = dx * a + dz * c, v = Math.abs(dx * c - dz * a), end = k >> d & 1 ? S.CELL / 2 + .1 : S.CELL / 2 - .15 - pad; if (u >= -.1 && u <= end && v < (m.t === 'gang' && u > 1.7 || m.t === 'gang' && !R0 ? 1.12 : .98) - pad * .8) return true; }
    return false;
  };
  const block = (m, x, z, pad) => { // Möbel
    if (m.t === 'gang') return false; const [mx, , mz] = S.pos(m), dx = x - mx, dz = z - mz, r = Math.hypot(dx, dz);
    const c = { dock: .3, labor: .8, kraft: 1.05, gewaechs: .4, kuppel: .5, schleuse: 1.1 }[m.t] || 0; if (r < c + pad) return true;
    for (let q = 0; q < 4; q++) { const [px, , pz, ry] = diag(q, 2.3), ex = dx - px, ez = dz - pz, u = ex * Math.cos(ry) - ez * Math.sin(ry), v = ex * Math.sin(ry) + ez * Math.cos(ry); if (Math.abs(u) < .85 + pad * .3 && v < .38 + pad * .6 && v > -1.5) return true; }
    return false;
  };
  S.walk = (x, z, b) => { const pad = .28; let ok = false; for (const m of S.mods) if (m.b === b) { if (Math.abs(x - S.pos(m)[0]) > 5 || Math.abs(z - S.pos(m)[2]) > 5) continue; if (inMod(m, x, z, pad)) ok = true; if (block(m, x, z, pad)) return false; } return ok; };
  S.modAt = (x, z, b) => { let best = null, bd = 9; for (const m of S.mods) if (b === undefined || m.b === b) { const p = S.pos(m), d = Math.max(Math.abs(p[0] - x), Math.abs(p[2] - z)); if (d < bd) { bd = d; best = m; } } return bd <= S.CELL / 2 + .1 ? best : null; };
  S.diag = diag;

  /* ---------- Bauvorschau ---------- */
  const _v = V();
  // Liefert {ok, why, b, i, j, x, y, z, neu} für den Blickstrahl
  S.plan = (t, pos, dir, minD = 4.6) => {
    let best = null, bs = 1e9;
    S.bases.forEach((B, b) => { if (!B) return; const seen = new Set(); S.mods.forEach(m => { if (m.b !== b) return; DIR.forEach(([a, c]) => { const i = m.i + a, j = m.j + c, k = i + ',' + j; if (seen.has(k) || at(b, i, j)) return; seen.add(k); _v.set(B.x + i * S.CELL, B.y + 1.3, B.z + j * S.CELL).sub(pos); const d = _v.length(); if (d > 26 || d < minD) return; const off = _v.normalize().dot(dir); const s = (1 - off) * 40 + d * .08; if (off > .6 && s < bs) { bs = s; best = { b, i, j, x: B.x + i * S.CELL, y: B.y, z: B.z + j * S.CELL }; } }); }); });
    if (t === 'schleuse' && !best) { // neue Station
      return S.spotNew(pos.x + dir.x * 9, pos.z + dir.z * 9, pos.y);
    }
    if (!best) return { ok: false, why: t === 'schleuse' ? 'Schau auf eine freie Stelle.' : 'Schau auf ein freies Ende deiner Station.' };
    return S.check(best, t);
  };
  // Bauplatz einer neuen Station am Grund
  S.spotNew = (x, z, fromY) => {
    if (W.cave.inside({ x, y: fromY, z }) > .5) return { x, y: fromY, z, b: -1, i: 0, j: 0, neu: true, ok: false, why: 'In den Grotten hält kein Fundament.' };
    let h = -999; for (let i = 0; i < 9; i++) h = Math.max(h, W.height(x + Math.sin(i * .7) * 3.2 * (i ? 1 : 0), z + Math.cos(i * .7) * 3.2 * (i ? 1 : 0))); const o = { b: -1, i: 0, j: 0, x, y: h + 2.2, z, neu: true };
    if (Math.abs(o.y - fromY) > 14) return { ...o, ok: false, why: 'Zu weit vom Grund. Tauche tiefer.' }; if (S.solids.some(q => Math.hypot(q.x - x, q.z - z) < q.r + 3.5)) return { ...o, ok: false, why: 'Hier steht schon eine Station.' }; return S.check(o, 'schleuse');
  };
  // Prüft Gelände, Tiefe und Felsen für einen Bauplatz
  S.check = (best, t) => {
    const r = t === 'gang' ? 1.4 : 3; let mx = -999, mn = 999; for (let i = 0; i < 9; i++) { const q = i ? r : 0, h = W.height(best.x + Math.sin(i * .785) * q, best.z + Math.cos(i * .785) * q); mx = Math.max(mx, h); mn = Math.min(mn, h); }
    best.ok = true; if (Math.hypot(best.x - W.cave.x, best.z - W.cave.z) < 15) { best.ok = false; best.why = 'Hier öffnet sich der Schacht.'; return best; } if (t === 'dock' && best.y > -9) { best.ok = false; best.why = 'Für das Boot ist es hier zu flach.'; return best; }
    if (mx > best.y + .1) { best.ok = false; best.why = 'Das Gelände ist hier zu hoch.'; } else if (best.y - mn > 24) { best.ok = false; best.why = 'Der Grund liegt zu tief für die Stützen.'; } else if (best.y > -3.6) { best.ok = false; best.why = 'Zu nah an der Oberfläche.'; }
    else if (W.solids.some(s => s.r > 1.5 && Math.hypot(s.x - best.x, s.z - best.z) < r + s.r * .7 && s.y + s.r > best.y - .3)) { best.ok = false; best.why = 'Ein Felsen ist im Weg.'; }
    return best;
  };
  let gk = '';
  S.showGhost = (t, p) => {
    if (!p || p.x === undefined) { S.ghost.visible = false; return; }
    let mask = 0; if (!p.neu) DIR.forEach(([a, c], d) => { if (at(p.b, p.i + a, p.j + c)) mask |= 1 << d; });
    const k = t + mask; if (k !== gk) { gk = k; S.ghost.geometry.dispose(); S.ghost.geometry = S.geo(t, mask)[0]; }
    S.ghost.visible = true; S.ghost.position.set(p.x, p.y, p.z); S.mGhost.uniforms.uTint.value.setRGB(...(p.ok ? [1, .2, .02] : [.9, .04, .08]));
  };

  /* ---------- Strom, Luft, Pflanzen ---------- */
  const USE = S.USE = { kapsel: .4, gang: .2, schleuse: .8, labor: 2.5, gewaechs: 2.5, kuppel: .6, kraft: 0, dock: 1 };
  S.tick = (dt, day) => {
    S.bases.forEach((B, b) => {
      if (!B) return; let gen = 0, use = 0, cap = 0;
      for (const m of S.mods) if (m.b === b) { use += USE[m.t]; if (m.t === 'kapsel') { gen += 1 + 2.2 * day; cap += 60; } if (m.t === 'schleuse') cap += 25; if (m.t === 'kraft') { const p = S.pos(m), hot = Math.hypot(p[0] - W.landmarks.schlot.x, p[2] - W.landmarks.schlot.z) < 60; m.out = hot ? 16 : 8; gen += m.out; cap += 120; if (m.rot) m.rot.rotation.y += dt * (hot ? 4 : 2); } }
      B.gen = gen; B.use = use; B.cap = cap; B.e = clamp((B.e === undefined ? cap * .5 : B.e) + (gen - use) * dt * .12, 0, cap); const cut = TS.alarm.tick(dt, B, b); B.on = (B.e > .5 || gen >= use) && !cut;
      // Notstrom: ohne Kraftwerk hält eine Schleuse nur, bis die Batterie leer ist
      for (const m of S.mods) if (m.b === b) {
        const mt = B.on ? S.mOn : S.mOff; if (m.mesh.material !== mt) { m.o.children.forEach(q => { if (q.material !== S.mGlass) q.material = mt; }); }
        if (m.t === 'gewaechs') { if (B.on) m.d.g = Math.min(1, (m.d.g || 0) + dt / 210); m.pl.forEach((p, i) => p.scale.setScalar(.12 + .95 * clamp((m.d.g || 0) * 1.25 - i * .02))); }
      }
    });
  };
  S.lights = out => { for (const m of S.mods) { if (S.bases[m.b].on === false) continue; const p = S.pos(m); out.push(m.t === 'gang' ? [p[0], p[1] + 1.5, p[2], 8, .5, .42, .3] : m.t === 'gewaechs' ? [p[0], p[1] + 2, p[2], 13, .9, .75, .7] : m.t === 'kraft' ? [p[0], p[1] + 1.6, p[2], 13, 1.3, .6, .18] : [p[0], p[1] + 2, p[2], 13, 1, .85, .6]); } };
}
