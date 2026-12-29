// bot.js – Autopilot: übernimmt den Taucher einer Person, die gegangen ist. Er bringt die Ladung heim,
// füllt das gemeinsame Lager mit Rohstoffen aus der Umgebung und ruht dazwischen in der Station.
'use strict';
{
  const { clamp, damp, V } = TS, W = TS.world, S = TS.station, B = TS.bot = {}, _d = V();
  const RAW = ['erz', 'quarz', 'kalk', 'faser', 'kupfer', 'harz'], SPEED = 3.1;
  B.start = p => { if (p.s.ride) { const m = TS.sim.homeMod(p.s); p.s.ride = 0; Object.assign(p.s, { inside: true, base: m.b, home: m.b }); p.P.set(...TS.sim.placeIn(m, p.id)); TS.sub.sync(); } p.bot = { goal: 'home', wait: 3, node: null, t: 0, skip: new Set(), vel: V() }; p.lamp = p.fast = p.scan = p.motor = p.rest = false; };
  const pushOut = (P, o) => { const dx = P.x - o.x, dy = P.y - o.y, dz = P.z - o.z, r = o.r + .5, d = Math.hypot(dx, dy, dz) || .01; if (d < r) { const k = r / d; P.set(o.x + dx * k, o.y + dy * k, o.z + dz * k); } };
  // Schwimmt auf einen Punkt zu, hält Abstand vom Grund und weicht Felsen und Modulen aus
  const swim = (p, x, y, z, dt) => {
    const b = p.bot, P = p.P; _d.set(x - P.x, 0, z - P.z); const l = _d.length() || 1, a = Math.min(l, 4), hx = P.x + _d.x / l * a, hz = P.z + _d.z / l * a, floor = Math.max(W.height(hx, hz), W.height(P.x, P.z)) + (l > 4 ? 2.4 : .95);
    _d.y = Math.max(y, floor) - P.y; if (_d.length() > 1) _d.normalize(); _d.multiplyScalar(SPEED); if (!b.near || (b.nt = (b.nt || 0) - dt) < 0) { b.nt = .6; b.near = W.solids.filter(o => Math.abs(o.x - P.x) < 9 && Math.abs(o.z - P.z) < 9); }
    for (const o of [...b.near, ...S.solids]) { const ex = P.x - o.x, ez = P.z - o.z, d = Math.hypot(ex, P.y - o.y, ez); if (d < o.r + 1.8) { const k = (o.r + 1.8 - d) * 2, q = Math.hypot(ex, ez) || 1; _d.x += (ex / q - ez / q * .8) * k; _d.z += (ez / q + ex / q * .8) * k; _d.y += k * .8; } }
    b.vel.lerp(_d, 1 - Math.exp(-2.2 * dt)); P.addScaledVector(b.vel, dt); P.y = clamp(P.y, W.height(P.x, P.z) + .85, -.6); for (const o of b.near) pushOut(P, o); for (const o of S.solids) pushOut(P, o);
    p.speed = b.vel.length(); p.moving = p.speed > .4; const yaw = Math.atan2(-b.vel.x, -b.vel.z); p.yaw += TS.angDiff(p.yaw, yaw) * (1 - Math.exp(-3 * dt)); p.pitch = damp(p.pitch, clamp(b.vel.y / SPEED, -.9, .9), 3, dt); return l;
  };
  const pick = p => { const m = TS.sim.homeMod(p.s), h = S.pos(m), G = TS.g, lim = Math.min(TS.SUIT[p.s.eq.suit] - 4, 26); let best = null, bs = 1e9; for (const o of W.nodes) { if (!RAW.includes(o.k) || G.taken[o.id] !== undefined || p.bot.skip.has(o.id) || -o.y > lim) continue; const d = Math.hypot(o.x - h[0], o.z - h[2]); if (d > 65 || d < 5) continue; const s = d + Math.hypot(o.x - p.P.x, o.z - p.P.z) + (G.store[o.k] || 0) * .8; if (s < bs) { bs = s; best = o; } } return best; };
  B.drive = (p, dt) => {
    const b = p.bot, s = p.s, SIM = TS.sim, m = SIM.homeMod(s), h = S.pos(m); b.t += dt;
    if (s.inside) { p.speed = 0; p.moving = false; if (SIM.count(p)) SIM.act(p, 'storeall'); if ((b.wait -= dt) > 0 || s.o2 < TS.TANK[s.eq.tank] * .98 || s.hp < 80) return; const n = pick(p); if (!n || TS.atmo.sunInfo(TS.g.t).day < .4) { b.wait = 6; return; } if (SIM.act(p, 'leave', { m: SIM.key(S.mods.find(q => q.b === s.base && (q.t === 'kapsel' || q.t === 'schleuse')) || m) })) { p.P.set(...SIM.exitSpot(m, p.yaw + Math.random() * 6)); b.vel.set(0, 0, 0); b.node = n; b.goal = 'node'; b.t = 0; b.near = null; } return; }
    if (b.goal === 'node') { const n = b.node; if (s.o2 < TS.TANK[s.eq.tank] * .45 || SIM.count(p) >= 10 || !n) { b.goal = 'home'; b.t = 0; } else if (TS.g.taken[n.id] !== undefined || b.t > 22) { b.skip.add(n.id); b.node = pick(p); b.t = 0; } else if (swim(p, n.x, n.y + 1.1, n.z, dt) < 1.6 && Math.abs(p.P.y - n.y) < 3.2) { SIM.act(p, 'node', { i: n.id }); b.skip.add(n.id); b.node = pick(p); b.t = 0; } }
    if (b.goal === 'home') { const l = swim(p, h[0], h[1] + 1.5, h[2], dt); if (l < 5.6 && SIM.act(p, 'enter', { m: SIM.key(m) }) || b.t > 60) { if (!s.inside) Object.assign(s, { inside: true, base: m.b }); p.P.set(...SIM.placeIn(m, p.id)); b.wait = 5 + Math.random() * 6; b.t = 0; } }
    SIM.aim(p);
  };
}
