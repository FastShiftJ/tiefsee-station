// sim.js – Spielregeln ohne Anzeige: Vorräte, Sammeln, Bauen, Vitalwerte, Ziele, Ausruhen.
// Allein und beim Gastgeber entscheidet dieses Modul. Beim Mitspieler rechnet es nur voraus und übernimmt Ergebnisse.
'use strict';
{
  const B = TS.sub, AL = TS.alarm, { clamp, V } = TS, W = TS.world, S = TS.station, F = TS.fauna, A = TS.atmo, I = TS.ITEMS;
  // role: solo | host | client. players: alle Taucher dieser Partie, me: der eigene
  const SIM = TS.sim = { role: 'solo', players: [], me: null, frame: 0, sleeping: false, onWorld: null, tap: null };

  /* ================= Taucher ================= */
  // s hält alles, was zu einer Person gehört (Vitalwerte, Tasche, Ausrüstung, Aufenthaltsort)
  SIM.personal = () => ({ inside: true, base: 0, home: 0, hp: 100, o2: 60, en: 100, food: 82, bag: {}, eq: { tank: 0, fins: 0, net: 0, akku: 0, suit: 0, pulse: 0, scoot: 0, lamp: 0 }, maxD: 0, warned: 0, ride: 0 });
  SIM.player = (id, name, color, s) => ({ id, name, color, s, P: V(), dir: V(0, 0, -1), yaw: 0, pitch: 0, speed: 0, lamp: false, fast: false, moving: false, motor: false, scan: false, air: false, pulse: 0, blink: false, rest: false, dead: false, bot: null, seq: 0, stingT: 0, seenZ: [1, 0, 0, 0], ps: {}, say() { } });
  SIM.byId = id => SIM.players.find(p => p.id === id);
  SIM.humans = () => SIM.players.filter(p => !p.bot);
  SIM.others = () => SIM.players.filter(p => p !== SIM.me);
  SIM.shared = () => SIM.role !== 'solo';
  SIM.aim = p => p.dir.set(-Math.sin(p.yaw) * Math.cos(p.pitch), Math.sin(p.pitch), -Math.cos(p.yaw) * Math.cos(p.pitch));
  // Spielstand aus Sicht einer Person: eigene Werte, gemeinsame Welt
  SIM.view = p => p.s === TS.g ? p.s : { ...TS.g, ...p.s };

  /* ================= Tasche, Lager, Kosten ================= */
  const g = () => TS.g;
  SIM.eMax = p => p.s.eq.akku ? 200 : 100;
  SIM.count = p => Object.values(p.s.bag).reduce((a, b) => a + b, 0);
  SIM.cap = p => (p.s.eq.net ? 60 : 30) + (p.s.ride ? 40 : 0);
  SIM.near = p => p.s.inside || S.mods.some(m => { const q = S.pos(m); return Math.hypot(q[0] - p.P.x, q[1] - p.P.y, q[2] - p.P.z) < 45; });
  SIM.have = (p, k) => (p.s.bag[k] || 0) + (SIM.near(p) ? g().store[k] || 0 : 0);
  SIM.can = (p, c) => Object.entries(c).every(([k, v]) => SIM.have(p, k) >= v);
  const dec = (o, k, v) => { o[k] = (o[k] || 0) - v; if (o[k] <= 0) delete o[k]; }, inc = (o, k, v) => { o[k] = (o[k] || 0) + v; };
  const pay = (p, c) => { for (const k in c) { const a = Math.min(c[k], p.s.bag[k] || 0); dec(p.s.bag, k, a); if (c[k] > a) dec(g().store, k, c[k] - a); } };
  const give = (p, k, v = 1) => {
    const a = Math.min(v, Math.max(0, SIM.cap(p) - SIM.count(p)));
    if (a < v && !SIM.near(p) && !a) { p.say('toast', 'Die Tasche ist voll'); p.say('sfx', 'no'); return false; }
    if (a) inc(p.s.bag, k, a); if (a < v && SIM.near(p)) inc(g().store, k, v - a);
    p.say('toast', `${v > 1 ? v + ' × ' : ''}${I[k][0]}`, 'item:' + k); return true;
  };
  SIM.hasLab = p => p.s.inside && !!S.bases[p.s.base] && S.bases[p.s.base].on && S.mods.some(m => m.b === p.s.base && m.t === 'labor');
  // Grund, warum etwas gerade nicht hergestellt werden kann, sonst ''
  SIM.craftWhy = (p, r) => { const s = p.s; return r.need && !g().lex[r.need] ? 'Bauplan fehlt: ' + (r.need === 'wrack' ? 'scanne das Wrack im Tangwald' : r.need === 'meridian' ? 'scanne die „Meridian“ in den Kristallgrotten' : 'scanne Vorposten Neun') : r.set && r.set[1] > 1 && ['suit', 'tank'].includes(r.set[0]) && s.eq[r.set[0]] < r.set[1] - 1 ? 'Erst die Stufe davor herstellen' : !s.inside ? 'Nur in der Station' : r.lab && !SIM.hasLab(p) ? 'Braucht ein Labor mit Strom' : ''; };

  /* ================= Weltänderungen: überall derselbe Weg ================= */
  const key = m => [m.b, m.i, m.j], mod = q => Array.isArray(q) ? S.at(q[0], q[1], q[2]) : null; SIM.key = key; SIM.mod = mod;
  const DO = {
    take: ([i]) => { g().taken[i] = g().clock; W.dirty(); }, back: ([ids]) => { ids.forEach(i => delete g().taken[i]); W.dirty(); }, air: ([i, until]) => { g().air[i] = until; },
    fish: ([gi, j]) => { const G = F.groups[gi], e = G && G.m[j]; if (e) e.p.set(G.home.x + 30, G.home.y, G.home.z + 30); },
    add: ([t, b, i, j, B]) => { if (B) S.bases[b] = { ...B }; if (!S.bases[b] || S.at(b, i, j)) return; S.add(t, b, i, j); S.refresh(); S.tick(.001, 1); }, del: ([b, i, j]) => { const m = S.at(b, i, j); if (m) S.remove(m); AL.gone(b, i, j); }, boat: ([u]) => { const o = g().sub; g().sub = u; if (!u) return; if (o && B.pilot() === SIM.me && o.dock === u.dock) Object.assign(u, { x: o.x, y: o.y, z: o.z, yaw: o.yaw }); if (!o) B.yaw = u.yaw; B.last.set(u.x, u.y, u.z); }, ...AL.DO,
    crop: ([b, i, j]) => { const m = S.at(b, i, j); if (m) m.d.g = 0; }, lex: ([k]) => { g().lex[k] = 1; }, goal: ([n]) => { g().goal = n; }, day: ([n]) => { g().day = n; }, end: () => { g().end = 1; }
  };
  SIM.apply = (type, d) => { if (DO[type]) DO[type](d); if (SIM.onWorld) SIM.onWorld(type, d); };
  const emit = SIM.emit = (type, ...d) => { SIM.apply(type, d); if (SIM.tap) SIM.tap(type, d); };

  /* ================= Plätze in und vor der Station ================= */
  SIM.placeIn = (m, n = 0) => { const p = S.pos(m), c = [[0, 1.35], [1.5, 0], [-1.5, 0], [0, -1.5], [0, 1.6], [1.2, 1.2]]; for (let i = 0; i < c.length; i++) { const [a, b] = c[(i + n) % c.length]; if (S.walk(p[0] + a, p[2] + b, m.b)) return [p[0] + a, p[1] + 1.62, p[2] + b]; } return [p[0], p[1] + 1.62, p[2] + 1.35]; };
  SIM.exitSpot = (m, yaw) => { const p = S.pos(m); for (let i = 0; i < 16; i++) { const a = yaw + Math.PI + (i % 2 ? 1 : -1) * (i >> 1) * .4, x = p[0] + Math.sin(a) * 4.9, z = p[2] + Math.cos(a) * 4.9, y = Math.max(p[1] + .6, W.height(x, z) + 1.4); if (S.solids.every(o => o.m === m || Math.hypot(o.x - x, o.z - z) > o.r + .8) && y < -.5) return [x, y, z]; } return [p[0], p[1] + 6, p[2]]; };
  SIM.homeMod = s => S.mods.find(m => m.b === s.home && (m.t === 'kapsel' || m.t === 'schleuse')) || S.mods.find(m => m.t === 'kapsel');

  /* ================= Aktionen: prüfen und ausführen ================= */
  const far = (p, x, y, z, r) => !(Math.hypot(x - p.P.x, y - p.P.y, z - p.P.z) < r);
  const hatch = m => m && (m.t === 'kapsel' || m.t === 'schleuse');
  const ACT = {
    node(p, { i }) { const o = W.nodes[i], r = p.s.ride; if (!o || o.gone || p.s.inside || far(p, o.x, o.y, o.z, r ? 13 : 8)) return false; if (r && !(g().sub.eq.arm && r === 1)) { p.say('back', [i]); return false; } if (g().taken[i] !== undefined) return false; if (!give(p, o.k)) { p.say('back', [i]); return false; } emit('take', i, p.id); p.say('sfx', r ? 'arm' : 'pick'); p.say('tally', 'sammeln', 1); p.say('tally', o.k, 1); return true; },
    air(p, { i }) { const o = W.air[i], G = g(); if (!o || p.s.inside || p.s.ride || far(p, o.x, o.y, o.z, 8)) return false; if ((G.air[i] || 0) > G.clock) { p.say('toast', 'Diese Koralle braucht noch einen Moment'); return false; } p.s.o2 = Math.min(TS.TANK[p.s.eq.tank], p.s.o2 + 60); emit('air', i, G.clock + 75); p.say('sfx', 'bubble'); p.say('toast', '60 Sekunden Luft'); return true; },
    fish(p, { g: gi, j }) { const G = F.groups[gi], e = G && G.k === 'funke' && !G.off && G.m[j]; if (!e || p.s.inside || p.s.ride || far(p, G.home.x, G.home.y, G.home.z, 45) && far(p, e.p.x, e.p.y, e.p.z, 16)) return false; if (!give(p, 'fisch')) return false; p.say('sfx', 'pick'); p.say('tally', 'fisch', 1); emit('fish', gi, j); return true; },
    enter(p, { m: k }) { const m = mod(k), q = hatch(m) && S.pos(m); if (!q || p.s.ride || far(p, q[0], q[1], q[2], 12)) return false; Object.assign(p.s, { inside: true, base: m.b, home: m.b }); p.rest = false; emit('hatch', ...key(m), p.id); return true; },
    leave(p, { m: k }) { const m = mod(k); if (!hatch(m) || !p.s.inside || p.s.base !== m.b) return false; p.s.inside = false; p.s.o2 = TS.TANK[p.s.eq.tank]; p.rest = false; emit('hatch', ...key(m), p.id); return true; },
    harvest(p, { m: k }) { const m = mod(k); if (!m || m.t !== 'gewaechs' || !p.s.inside || p.s.base !== m.b) return false; if ((m.d.g || 0) < 1) { p.say('sfx', 'no'); return false; } g().stat.harvest++; emit('crop', ...key(m)); give(p, 'kohl', 4); give(p, 'faser', 1); p.say('sfx', 'pick'); p.say('tally', 'ernte', 1); return true; },
    eat(p, { k }) { const it = Object.hasOwn(I, k) && I[k], s = p.s; if (!it || !s.bag[k] || !it[2] && !it[3]) return false; if (it[2]) { if (s.food > 97) { p.say('toast', 'Du bist satt'); return false; } s.food = Math.min(100, s.food + it[2]); g().stat.ate++; } if (it[3]) { if (s.hp > 98) { p.say('toast', 'Du bist unverletzt'); return false; } s.hp = Math.min(100, s.hp + it[3]); } dec(s.bag, k, 1); p.say('sfx', 'eat'); return true; },
    store(p, { k }) { if (!p.s.inside || !p.s.bag[k]) return false; inc(g().store, k, p.s.bag[k]); delete p.s.bag[k]; p.say('sfx', 'click'); return true; },
    storeall(p) { if (!p.s.inside) return false; for (const k in p.s.bag) if (!I[k][2] && !I[k][3]) { inc(g().store, k, p.s.bag[k]); delete p.s.bag[k]; } p.say('sfx', 'click'); return true; },
    take(p, { k }) { const n = Math.min(SIM.cap(p) - SIM.count(p), g().store[k] || 0, 10); if (!p.s.inside || !g().store[k]) return false; if (n <= 0) { p.say('toast', 'Die Tasche ist voll'); return false; } inc(p.s.bag, k, n); dec(g().store, k, n); p.say('sfx', 'click'); return true; },
    craft(p, { k }) { const r = TS.RECIPES.find(x => x.id === k), s = p.s; if (!r || SIM.craftWhy(p, r) || r.set && s.eq[r.set[0]] >= r.set[1] || !SIM.can(p, r.c)) { p.say('sfx', 'no'); return false; } pay(p, r.c); if (r.set) { s.eq[r.set[0]] = r.set[1]; if (r.set[0] === 'tank') s.o2 = TS.TANK[r.set[1]]; if (r.set[0] === 'akku') s.en = 200; p.say('toast', r.n + ' hergestellt', 'eq:' + k, 1); } else give(p, r.give, 1); p.say('sfx', 'craft'); p.say('tally', 'bauen', 1); return true; },
    build(p, q) {
      const M = TS.MODULES.find(m => m.id === q.t), no = t => { if (t) p.say('toast', t); p.say('sfx', 'no'); p.say('built', q.t, false); return false; }; if (!M || M.need && !g().lex[M.need]) return no(); if (!SIM.can(p, M.c)) return no('Dafür fehlen Rohstoffe');
      let o, B = 0; if (q.neu) { if (q.t !== 'schleuse' || !Number.isFinite(q.x + q.z) || Math.hypot(q.x - p.P.x, q.z - p.P.z) > 16) return no(); o = S.spotNew(q.x, q.z, p.P.y); if (o.ok) { o.b = S.bases.length; B = { x: o.x, y: o.y, z: o.z, e: 15 }; } }
      else { const b = S.bases[q.b]; if (!b || !Number.isInteger(q.i) || !Number.isInteger(q.j) || S.at(q.b, q.i, q.j)) return no('Dieser Platz ist schon belegt.'); if (!S.DIR.some(([a, c]) => S.at(q.b, q.i + a, q.j + c))) return no(); o = S.check({ b: q.b, i: q.i, j: q.j, x: b.x + q.i * S.CELL, y: b.y, z: b.z + q.j * S.CELL }, q.t); if (far(p, o.x, o.y, o.z, 34)) return no(); }
      if (!o.ok) return no(o.why); pay(p, M.c); emit('add', q.t, o.b, o.i, o.j, B, p.id); p.say('toast', M.n + ' eingerastet', 'mod:' + q.t, 1); p.say('built', q.t, true, q.neu ? 1 : 0); p.say('tally', 'modul', 1); return true;
    },
    remove(p, { m: k }) { const m = mod(k); if (!m) return false; const why = S.canRemove(m) || (SIM.players.some(q => q.s.inside && q.s.base === m.b && S.modAt(q.P.x, q.P.z, m.b) === m) ? (p.s.inside && S.modAt(p.P.x, p.P.z, m.b) === m ? 'Du stehst gerade darin.' : 'Darin ist gerade jemand.') : ''); if (why) { p.say('toast', why); p.say('sfx', 'no'); return false; } const c = TS.MODULES.find(x => x.id === m.t).c; for (const i in c) inc(g().store, i, c[i]); emit('del', ...key(m)); p.say('toast', 'Abgebaut, Rohstoffe im Lager'); p.say('sfx', 'build'); return true; },
    pulse(p) {
      if (p.s.ride) { const u = g().sub; if (!u.eq.sonar || g().clock < (B.ping || 0)) return false; if (u.en < 4) { p.say('toast', 'Der Fahrakku ist leer'); return false; } u.en -= 3; B.ping = g().clock + 4; p.pulse = .35; emit('sonar', p.id); return true; }
      if (!p.s.eq.pulse || p.s.inside) return false; if (p.s.en < 15) { p.say('toast', 'Zu wenig Energie'); return false; } p.s.en -= 15; p.pulse = .35; emit('pulse', p.id); return true; },
    scan(p, { k }) {
      const L = Object.hasOwn(TS.LEX, k) && TS.LEX[k], G = g(); if (!L || G.lex[k]) return false; if (p.s.en < 1) { p.say('toast', 'Akku leer'); return false; }
      const l = W.landmarks[k], ok = l ? !far(p, l.x, l.y, l.z, l.r + 16) : F.SP[k] ? F.list.some(e => e.k === k && !far(p, e.p.x, e.p.y, e.p.z, k === 'riese' ? 75 : 40)) : W.types[k] && W.types[k].list.some(o => Math.abs(o.x - p.P.x) < 14 && Math.abs(o.z - p.P.z) < 14); if (!ok) return false;
      p.s.en = Math.max(0, p.s.en - 2); emit('lex', k, p.id); p.say('tally', 'scannen', 1); return true;
    },
    rest(p) { if (!p.s.inside || SIM.sleeping) return false; if (AL.busy(p.s.base)) { p.say('toast', 'Bei Alarm schläft hier niemand'); return false; } p.rest = true; const all = SIM.humans(), w = all.filter(q => !q.rest); if (w.length) { emit('rest', p.id, all.length - w.length, all.length); return true; } sleep(); return true; },

    /* ---------- U-Boot ---------- */
    boat(p, { k }) {
      const r = TS.BOAT.find(x => x.id === k), u = g().sub, m = p.s.inside && S.mods.find(q => q.b === p.s.base && q.t === 'dock'), no = t => { p.say('toast', t); p.say('sfx', 'no'); return false; }; if (!r || !m) return no('Das geht nur an einem Bootsdock');
      if (r.set ? !u : u) return false; if (r.set) { if (u.dock !== p.s.base) return no('Die „Orka“ liegt nicht an diesem Dock'); if (u.eq[r.set[0]] >= r.set[1]) return false; if (u.eq[r.set[0]] < r.set[1] - 1) return no('Erst die Stufe davor einbauen'); } else if (!S.bases[p.s.base].on) return no('Das Dock hat keinen Strom');
      if (!SIM.can(p, r.c)) return no('Dafür fehlen Rohstoffe'); pay(p, r.c); if (r.set) { u.eq[r.set[0]] = r.set[1]; if (r.set[0] === 'akku') u.en = 220; } else { const b = B.berth(m); g().sub = B.fresh(b[0], b[1], b[2], m.b); } B.sync(); p.say('sfx', 'craft'); p.say('toast', r.set ? r.n + ' eingebaut' : 'Die „Orka“ liegt bereit', 'boat:' + r.id, 1); p.say('tally', r.set ? 'ausbau' : 'boot', 1); return true;
    },
    paint(p, { k }) { const u = g().sub; if (!u || !p.s.inside || u.dock !== p.s.base || !TS.PAINT[k]) return false; u.paint = k | 0; B.sync(); p.say('sfx', 'craft'); return true; },
    board(p) {
      const u = g().sub, s = p.s; if (!u || s.ride || p.dead) return false; if (s.inside) { const m = S.modAt(p.P.x, p.P.z, s.base); if (u.dock !== s.base || !m || m.t !== 'dock') return false; } else if (B.near(p.P) > 7) return false;
      let n = 1; while (n <= B.SEATS && B.at(n)) n++; if (n > B.SEATS) { p.say('toast', 'Alle vier Plätze sind besetzt'); return false; } s.inside = false; s.ride = n; p.rest = false; p.seq++; B.seat(n, p.P); p.say('ride', n, p.seq); emit('hop', p.id, n); return true;
    },
    off(p) { const u = g().sub, s = p.s; if (!u || !s.ride) return false; const n = s.ride; s.ride = 0; s.o2 = TS.TANK[s.eq.tank]; let pos; if (u.dock >= 0 && B.dockMod(u.dock)) { s.inside = true; s.base = s.home = u.dock; pos = SIM.placeIn(B.dockMod(u.dock), p.id); } else pos = B.beside(n); force(p, pos); if (n === 1) B.sync(); emit('hop', p.id, 0); return true; },
    helm(p) { if (!p.s.ride || p.s.ride === 1 || B.pilot()) return false; p.s.ride = 1; p.seq++; B.seat(1, p.P); p.say('ride', 1, p.seq); return true; },
    undock(p) { const u = g().sub; if (p.s.ride !== 1 || !(u.dock >= 0)) return false; u.dock = -1; B.sync(); emit('clamp', 0); return true; },
    dock(p) { const u = g().sub, m = p.s.ride === 1 && u.dock < 0 && B.dockNear(); if (!m) return false; u.dock = m.b; B.sync(); emit('clamp', 1); for (const q of SIM.players) if (q.s.ride) { q.s.ride = 0; Object.assign(q.s, { inside: true, base: m.b, home: m.b }); force(q, SIM.placeIn(m, q.id)); } return true; },
    ...AL.ACT,
    // Belohnung der Tagesaufgabe: nur feste Pakete und nur einmal je Partie und Person
    gift(p, { k }) { const r = TS.profile.GIFTS[k]; if (!r || p.gift) return false; p.gift = 1; for (const i in r) inc(g().store, i, r[i]); emit('gift', p.id, k); return true; }
  };
  const force = (p, pos) => { p.seq++; p.P.set(...pos); p.say('force', { inside: p.s.inside, base: p.s.base, ride: p.s.ride, pos, seq: p.seq }); };
  SIM.act = (p, type, q = {}) => { if (!Object.hasOwn(ACT, type) || p.dead || !q) return false; return ACT[type](p, q); };

  /* ================= Ausruhen: die Zeit springt erst, wenn alle ruhen ================= */
  const sleep = () => { SIM.sleeping = true; emit('sleep'); setTimeout(() => { if (!SIM.sleeping) return; SIM.sleeping = false; const night = SIM.skip(); emit('wake', night ? 1 : 0); }, 800); };
  SIM.skip = () => {
    const G = g(), night = A.sunInfo(G.t).day < .4, to = night ? A.DAY * .06 : A.DAY * .64, d = (to - G.t + A.DAY) % A.DAY; if (G.t + d >= A.DAY) G.day++; G.t = to; G.clock += d;
    for (const p of SIM.players) { p.rest = false; p.s.food = Math.max(8, p.s.food - d * .045); p.s.hp = Math.min(100, p.s.hp + 40); p.s.en = SIM.eMax(p); } for (let i = 0; i < 40; i++) S.tick(d / 40, night ? .2 : .8); F.reset(); return night;
  };

  /* ================= Schaden ================= */
  SIM.damage = (p, v, why) => { if (p.dead || p.s.inside || p.s.ride) return; p.s.hp -= v; if (p.s.hp <= 0) die(p, why); };
  const die = SIM.die = (p, why) => {
    p.s.ride = 0; const s = p.s, m = SIM.homeMod(s); let lost = 0; for (const k in s.bag) { const l = Math.floor(s.bag[k] / 2); lost += l; dec(s.bag, k, l); }
    Object.assign(s, { inside: true, base: m.b, home: m.b, hp: 70, o2: TS.TANK[s.eq.tank], en: Math.max(s.en, 40), food: Math.max(s.food, 35) }); p.lamp = false; p.seq++; const pos = SIM.placeIn(m, p.id);
    if (p === SIM.me) p.dead = true; else p.P.set(...pos); if (!SIM.shared()) F.reset(); p.say('rescue', { why, lost, base: m.b, pos, seq: p.seq });
  };
  const who = P => SIM.byId(P.id);
  F.onBite = (e, v, P) => { const p = who(P); if (p && p.s.ride) B.hurt(v * .5, 'Der Grottenwächter rammt das Boot'); else if (p) SIM.damage(p, v, e.k === 'jaeger' ? 'Ein Tangschleicher hat dich erwischt. Halte den Blick auf ihn gerichtet und leuchte ihn an.' : e.k === 'waechter' ? 'Der Grottenwächter hat dich gerammt. Licht aus und langsam schwimmen, dann lässt er dich in Ruhe.' : 'Das Laternenmaul war schneller. Halte Abstand zum grünen Licht.'); };
  F.onSting = (e, P) => { const p = who(P); if (!p || p.stingT > 0 || p.s.inside) return; p.stingT = 1.4; SIM.damage(p, 6, 'Die Nesselfäden einer Qualle haben dich gelähmt.'); p.say('toast', 'Genesselt'); };
  F.onNotice = (e, P) => { const p = who(P); if (!p) return; if (!p.s.warned) { p.s.warned = 1; p.say('radio', 'Etwas Großes kreist zwischen den Stängeln. Nicht wegsehen.', 5); } p.say('sfx', 'creak'); };
  F.onCharge = (e, P) => { const p = who(P); if (p) p.say('sfx', 'roar'); };
  const hear = (e, t, d, v) => { for (const p of SIM.players) if (p.P.distanceTo(e.p) < 130 && !p.s.inside) { p.say('radio', t, d); p.say('song', v); } };
  F.onFlee = e => hear(e, 'Die Lichter erlöschen. Er ist fort, vorerst.', 5, .5); F.onCurious = e => hear(e, 'Die Lichterreihen drehen bei. Er kommt näher.', 6, 1);

  /* ================= Vitalwerte ================= */
  // decide: nur wer entscheidet, verteilt Schaden und Funksprüche. Der Mitspieler rechnet die Anzeige voraus.
  SIM.vitals = (p, dt, decide) => {
    const s = p.s, P = p.P, dep = Math.max(0, -P.y), B = S.bases[s.base], pw = B && B.on, tank = TS.TANK[s.eq.tank]; p.air = !s.inside && !s.ride && P.y > -.12; p.stingT -= dt;
    if (s.inside) { if (pw || s.base === 0) { s.o2 = Math.min(tank, s.o2 + dt * tank * .4); s.en = Math.min(SIM.eMax(p), s.en + dt * 9); if (s.food > 20) s.hp = Math.min(100, s.hp + dt * 1.1); } else s.o2 = Math.max(0, s.o2 - dt * .3); }
    else if (s.ride) { const u = g().sub, live = u && u.en > 0; s.o2 = clamp(s.o2 + dt * (live ? tank * .3 : -.4), 0, tank); if (live) { s.en = Math.min(SIM.eMax(p), s.en + dt * 4); if (s.food > 20) s.hp = Math.min(100, s.hp + dt * .6); } else if (p.lamp) { p.lamp = false; p.say('dark'); } }
    else {
      if (p.air) s.o2 = Math.min(tank, s.o2 + dt * tank * .5); else s.o2 = Math.max(0, s.o2 - dt * (1 + dep / 130) * (p.fast && p.moving && !p.motor ? 1.25 : 1));
      if (p.lamp) { s.en -= dt * .32; if (s.en <= 0) { p.lamp = false; p.say('dark'); } } if (p.motor) s.en -= dt * 1.1; s.en = Math.max(0, s.en - dt * .02);
    }
    if (!p.bot) s.food = Math.max(0, s.food - dt * (p.fast && !s.inside ? .1 : .068)); if (!decide) return; const lim = TS.SUIT[s.eq.suit];
    if (s.o2 <= 0 && s.ride) { s.ride = 0; die(p, 'Im Boot ohne Strom ging die Luft aus.'); B.sync(); return; } if (s.o2 <= 0) SIM.damage(p, dt * 14, 'Die Flasche war leer. Blasenkorallen, die Oberfläche und jede Station mit Strom füllen sie auf.'); if (s.food <= 0) SIM.damage(p, dt * 1.2, 'Du bist vor Hunger ohnmächtig geworden.');
    if (dep > lim) SIM.damage(p, dt * (3 + (dep - lim) * .45), `Der Druck in ${Math.round(dep)} m Tiefe war zu viel für den ${TS.SUITN[s.eq.suit]}.`);
    if (!s.inside && !p.bot) { s.maxD = Math.max(s.maxD, dep); const z = W.zoneAt(P); if (!p.seenZ[z] && (z === 3 || -W.height(P.x, P.z) - dep < 26)) { p.seenZ[z] = 1; g().seen[z] = 1; p.say('radio', ['', 'Tangwald. Zwischen den Stängeln sieht man nicht weit, aber man wird gesehen.', 'Der Graben. Ab hier kommt das Licht von denen, die hier leben.', 'Die Kristallgrotten. Licht, das nie eine Sonne gesehen hat.'][z], 7); p.say('sfx', 'goal'); } }
  };

  /* ================= Zeitschritt ================= */
  // Was die Tiere von einem Taucher wahrnehmen
  SIM.sense = (p, day) => Object.assign(p.ps, { id: p.id, pos: p.P, dir: p.dir, speed: p.s.ride ? B.speed : p.speed, lamp: p.s.ride ? !!(B.pilot() || p).lamp : p.lamp, inside: p.s.inside || p.dead || p.s.ride > 0, ride: p.s.ride > 0, day, hp: p.s.hp, t: g().clock, frame: SIM.frame, pulse: p.pulse > 0, blink: p.blink, zone: W.zoneAt(p.P) });
  // Nachwachsen, wo gerade niemand hinsieht
  const regrow = () => { const G = g(), ids = []; for (const k in G.taken) { const o = W.nodes[k]; if (G.clock - G.taken[k] > 900 && SIM.players.every(p => Math.hypot(o.x - p.P.x, o.z - p.P.z) > 70)) ids.push(+k); } if (ids.length) emit('back', ids); };
  const goals = () => { const G = g(), L = TS.GOALS, hs = SIM.humans(); let n = G.goal; while (n < L.length && hs.some(p => L[n].test(SIM.view(p)))) n++; if (n !== G.goal) emit('goal', n); if (G.lex.riese && !G.end) emit('end'); };
  // Mitspieler: Zeit und Anzeige laufen weiter, Entscheidungen kommen vom Gastgeber
  SIM.follow = dt => {
    const G = g(); SIM.frame++; G.clock += dt; G.t = (G.t + dt) % A.DAY; const { day } = A.sunInfo(G.t); S.tick(dt, day); B.step(dt); if (!SIM.me.dead) SIM.vitals(SIM.me, dt, false); if (SIM.me.moving || !SIM.me.s.inside) SIM.me.rest = false; if (!SIM.me.s.inside) SIM.me.s.maxD = Math.max(SIM.me.s.maxD, -SIM.me.P.y);
    const ps = SIM.players.map(p => SIM.sense(p, day)); for (const p of SIM.players) { p.blink = false; p.pulse -= dt; } return ps;
  };
  SIM.step = dt => {
    const G = g(); SIM.frame++; G.clock += dt; G.t += dt; if (G.t >= A.DAY) { G.t -= A.DAY; emit('day', G.day + 1); } const { day } = A.sunInfo(G.t);
    S.tick(dt, day); B.step(dt); B.rules(dt); AL.rules(dt); for (const p of SIM.players) { if (p.bot) TS.bot.drive(p, dt); if (!p.dead) SIM.vitals(p, dt, true); if (p.rest && (p.moving || !p.s.inside)) p.rest = false; }
    if (SIM.frame % 600 === 0) regrow(); if (SIM.frame % 6 === 0) { goals(); const h = SIM.humans(); if (!SIM.sleeping && h.length > 1 && h.every(p => p.rest)) sleep(); }
    F.think(dt, SIM.players.map(p => SIM.sense(p, day)), S.solids); for (const p of SIM.players) { p.blink = false; p.pulse -= dt; }
  };
}
