// Tiefsee-Station · Fast-Shift_J Studios
// core.js – Mathe, Rauschen, Farben und der Geometrie-Baukasten
'use strict';
const TS = window.TS = {};
{
  const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
  const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };

  // Reproduzierbarer Zufall: die Welt ist bei jedem Start dieselbe
  const rng = seed => () => {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };

  const perm = new Uint8Array(512), gx = new Float32Array(256), gz = new Float32Array(256);
  {
    const r = rng(7041), p = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) { const j = r() * (i + 1) | 0; [p[i], p[j]] = [p[j], p[i]]; }
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
    for (let i = 0; i < 256; i++) { const a = i / 256 * Math.PI * 2; gx[i] = Math.cos(a); gz[i] = Math.sin(a); }
  }
  // Gradientenrauschen, etwa -1..1
  const noise = (x, z) => {
    const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
    const X = xi & 255, Z = zi & 255;
    const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = zf * zf * zf * (zf * (zf * 6 - 15) + 10);
    const g = (i, j, dx, dz) => { const h = perm[perm[X + i] + Z + j]; return gx[h] * dx + gz[h] * dz; };
    return 1.5 * lerp(lerp(g(0, 0, xf, zf), g(1, 0, xf - 1, zf), u), lerp(g(0, 1, xf, zf - 1), g(1, 1, xf - 1, zf - 1), u), v);
  };
  const fbm = (x, z, oct = 4) => { let s = 0, a = .5; for (let i = 0; i < oct; i++) { s += a * noise(x, z); x = x * 2.03 + 17.1; z = z * 2.03 - 9.7; a *= .5; } return s; };

  // Hexfarbe -> linear
  const cache = {};
  const C = h => cache[h] || (cache[h] = [h >> 16 & 255, h >> 8 & 255, h & 255].map(v => Math.pow(v / 255, 2.2)));
  const mixC = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const _m = new THREE.Matrix4(), _nm = new THREE.Matrix3(), _v = V(), _e = new THREE.Euler(), _q = new THREE.Quaternion(), _s = V(), _p = V();

  // GB sammelt Einzelteile in EINER Geometrie (ein Draw-Call).
  // aux.x = Eigenleuchten, aux.y = Schwingweite (Pflanzen) oder Innenraum-Kennung (Module)
  class GB {
    constructor() { this.p = []; this.n = []; this.c = []; this.a = []; this.i = []; this.base = new THREE.Matrix4(); }
    add(geo, o = {}) {
      const sc = o.sc === undefined ? 1 : o.sc;
      _s.set(...(Array.isArray(sc) ? sc : [sc, sc, sc]));
      _e.set(...(o.rot || [0, 0, 0]), o.order || 'XYZ');
      _m.compose(_p.set(...(o.at || [0, 0, 0])), _q.setFromEuler(_e), _s);
      if (o.m) _m.premultiply(o.m);
      _m.premultiply(this.base);
      _nm.getNormalMatrix(_m);
      const P = geo.attributes.position, N = geo.attributes.normal, off = this.p.length / 3;
      const col = typeof o.c === 'function' ? null : Array.isArray(o.c) ? o.c : C(o.c === undefined ? 0xffffff : o.c);
      for (let i = 0; i < P.count; i++) {
        _v.fromBufferAttribute(P, i);
        const lx = _v.x, ly = _v.y, lz = _v.z;
        _v.applyMatrix4(_m);
        const px = _v.x, py = _v.y, pz = _v.z;
        this.p.push(px, py, pz);
        _v.fromBufferAttribute(N, i).applyMatrix3(_nm).normalize();
        this.n.push(_v.x, _v.y, _v.z);
        const k = col || o.c(px, py, pz, lx, ly, lz, _v);
        this.c.push(k[0], k[1], k[2]);
        this.a.push(typeof o.e === 'function' ? o.e(px, py, pz, lx, ly, lz) : o.e || 0, typeof o.s === 'function' ? o.s(px, py, pz, lx, ly, lz) : o.s || 0);
      }
      if (geo.index) for (let i = 0; i < geo.index.count; i++) this.i.push(off + geo.index.array[i]);
      else for (let i = 0; i < P.count; i++) this.i.push(off + i);
      return this;
    }
    box(w, h, d, o) { return this.add(new THREE.BoxGeometry(w, h, d), o); }
    cyl(r0, r1, h, seg, o = {}) { return this.add(new THREE.CylinderGeometry(r0, r1, h, seg, o.hs || 1, !!o.open), o); }
    ball(r, seg, o) { return this.add(new THREE.SphereGeometry(r, seg, Math.max(4, seg * .7 | 0)), o); }
    ico(r, d, o) { return this.add(new THREE.IcosahedronGeometry(r, d), o); }
    torus(R, r, s, t, o) { return this.add(new THREE.TorusGeometry(R, r, s, t, o.arc || Math.PI * 2), o); }
    tube(pts, r, seg, rad, o) { return this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V(...p))), seg, r, rad), o); }
    // Viereck a-b-c-d (gegen den Uhrzeigersinn), flache Normale
    quad(a, b, c, d, o = {}) {
      const off = this.p.length / 3, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
      let u2 = u, w2 = w;
      if (Math.abs(u[0]) + Math.abs(u[1]) + Math.abs(u[2]) < 1e-6) u2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      if (Math.abs(w[0]) + Math.abs(w[1]) + Math.abs(w[2]) < 1e-6) w2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      _v.set(u2[1] * w2[2] - u2[2] * w2[1], u2[2] * w2[0] - u2[0] * w2[2], u2[0] * w2[1] - u2[1] * w2[0]).normalize();
      const nx = _v.x, ny = _v.y, nz = _v.z;
      const col = typeof o.c === 'function' ? null : Array.isArray(o.c) ? o.c : C(o.c === undefined ? 0xffffff : o.c);
      _nm.getNormalMatrix(this.base);
      [a, b, c, d].forEach((q, k) => {
        _v.set(...q).applyMatrix4(this.base); this.p.push(_v.x, _v.y, _v.z);
        const N = o.n ? o.n[k] : [nx, ny, nz];
        _v.set(...N).applyMatrix3(_nm).normalize(); this.n.push(_v.x, _v.y, _v.z);
        const cc = col || o.c(...q); this.c.push(cc[0], cc[1], cc[2]);
        this.a.push(typeof o.e === 'function' ? o.e(...q) : o.e || 0, typeof o.s === 'function' ? o.s(...q) : o.s || 0);
      });
      this.i.push(off, off + 1, off + 2, off, off + 2, off + 3);
      return this;
    }
    build() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
      g.setAttribute('aux', new THREE.Float32BufferAttribute(this.a, 2));
      g.setIndex(this.i);
      g.computeBoundingSphere();
      return g;
    }
  }
  // Verformt eine Three-Geometrie und rechnet die Normalen neu
  const warp = (geo, fn) => {
    const P = geo.attributes.position;
    for (let i = 0; i < P.count; i++) { _v.fromBufferAttribute(P, i); fn(_v); P.setXYZ(i, _v.x, _v.y, _v.z); }
    geo.computeVertexNormals();
    return geo;
  };
  // Klumpiger Stein; IcosahedronGeometry ist nicht indiziert, daher Normalen aus der Form ableiten
  const rockGeo = (r, detail, amp, seed, flat = 1) => {
    const g = new THREE.IcosahedronGeometry(r, detail), P = g.attributes.position, N = g.attributes.normal;
    const f = v => { const l = v.length() || 1, x = v.x / l, y = v.y / l, z = v.z / l; return r * (1 + amp * (noise(x * 1.7 + seed, z * 1.7 + y * 1.3) + (detail > 3 ? .3 : .22) * noise(x * 3.9 + y * 3 + seed, z * 3.9 - y * 2.2))); };
    const a = V(), b = V(), c = V(), t1 = V(), t2 = V(), n = V();
    for (let i = 0; i < P.count; i++) {
      a.fromBufferAttribute(P, i).normalize(); n.copy(a);
      t1.set(Math.abs(a.y) < .8 ? 0 : 1, Math.abs(a.y) < .8 ? 1 : 0, 0).cross(a).normalize(); t2.crossVectors(a, t1);
      b.copy(a).addScaledVector(t1, .06).normalize(); b.multiplyScalar(f(b)); b.y *= flat;
      c.copy(a).addScaledVector(t2, .06).normalize(); c.multiplyScalar(f(c)); c.y *= flat;
      a.multiplyScalar(f(a)); a.y *= flat; P.setXYZ(i, a.x, a.y, a.z);
      b.sub(a).cross(c.sub(a)).normalize(); if (b.dot(n) < 0) b.negate(); N.setXYZ(i, b.x, b.y, b.z);
    }
    return g;
  };

  Object.assign(TS, { clamp, lerp, smooth, damp, angDiff, rng, noise, fbm, C, mixC, V, GB, warp, rockGeo });
}
