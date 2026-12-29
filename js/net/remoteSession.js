// Partie beim Mitspieler: Die eigene Figur bewegt sich sofort auf diesem Gerät. Alles andere – Mitspieler, Tiere,
// Vorräte, Vitalwerte, Station – kommt vom Gastgeber und wird leicht verzögert flüssig nachgeführt.
import { packDiver, unpackAnimal, unpackDiver } from './codec.js';
import { diverTrack, NetClock, pose, Track } from './puppet.js';

const { sim: SIM, station: S, fauna: F, game: G, ui: UI, V } = TS;
const SEND = 0.1;
const URGENT = 0.045;
const LOST_ANIMAL = 1.2;         // Sekunden ohne Meldung, dann ist ein Tier außer Reichweite
const LOST_SCHOOL = 3.5;
const v = V();

export class RemoteSession {
  /** send(msg) verschickt eine Nachricht an den Gastgeber. */
  constructor(snap, send) {
    this.send = send;
    this.clock = new NetClock();
    this.clock.receive(snap.t);
    this.time = 0;
    this.sinceSend = 0;
    this.acts = [];
    this.urgent = false;
    this.heard = performance.now();
    this.snap = snap;
    const { me } = SIM;
    me.id = snap.you;
    me.seq = snap.seq;
    this.players = [];
    this._roster(snap.roster);
    for (const [id, ...d] of snap.divers) this._diver(snap.t, id, d);
    // Körperhaltung der Tiere, die beim Gastgeber deren Verhalten festlegt
    for (const e of F.list) { e.back = e.k === 'kalmar'; e.upright = e.s.beh === 'jelly'; e.vert = e.s.beh === 'needle'; e.track = null; e.heard = -9; }
    for (const q of F.groups) q.net = null;
  }

  /** Spielstand für den Aufbau der Welt auf diesem Gerät. */
  state() {
    const { snap } = this;
    return { ...G.fresh(), ...snap.world, ...snap.personal, bases: snap.bases, mods: snap.mods, pos: snap.pos, yaw: snap.yaw };
  }

  close() {
    for (const e of F.list) { e.back = e.upright = e.vert = 0; e.track = null; }
  }

  /** Sekunden seit der letzten Nachricht des Gastgebers. */
  get silence() {
    return (performance.now() - this.heard) / 1000;
  }

  // ---------------------------------------------------------------- Meldungen des Gastgebers

  receive([, t, divers, world, events, me, own, says, fauna]) {
    this.heard = performance.now();
    this.clock.receive(t);
    const g = TS.g;
    for (const [id, ...d] of divers) this._diver(t, id, d);
    if (world) {
      if (world.c) {
        const [time, day, clock] = world.c;
        if (Math.abs(time - g.t) > 0.4) g.t = time;
        if (Math.abs(clock - g.clock) > 0.4) g.clock = clock;
        g.day = day;
      }
      world.e?.forEach((e, i) => { if (S.bases[i]) S.bases[i].e = e; });
      world.w?.forEach((w, i) => { if (S.bases[i]) S.bases[i].wet = w; });
      if (world.b && g.sub) [g.sub.hp, g.sub.en] = world.b;
      for (const [b, i, j, k] of world.g || []) { const m = S.at(b, i, j); if (m) m.d.g = k; }
      if (world.s) { g.store = world.s; G.touch(); }
    }
    if (own) { [g.bag, g.eq] = own; G.touch(); }
    if (me) this._vitals(me);
    for (const [type, ...d] of events) {
      if (type === 'roster') this._roster(d[0], true);
      else SIM.apply(type, d);
    }
    for (const s of says) G.say(...s);
    if (fauna) this._animals(t, fauna);
  }

  /** Vorausberechnete Werte sanft angleichen, echte Sprünge (Biss, Mahlzeit) sofort übernehmen. */
  _vitals(list) {
    const g = TS.g;
    ['hp', 'o2', 'en', 'food'].forEach((k, i) => { const d = list[i] - g[k]; g[k] = k === 'hp' || Math.abs(d) > 4 ? list[i] : g[k] + d * 0.3; });
    if (list[1] <= 0) g.o2 = 0;
  }

  _roster(list, news) {
    for (const [id, name, color, bot] of list) {
      let p = id === SIM.me.id ? SIM.me : this.players.find((q) => q.id === id);
      if (!p) {
        p = SIM.player(id, name, color, SIM.personal());
        p.track = diverTrack();
        if (news) UI.toast(`${name} taucht mit`);
      } else if (news && !p.bot && bot) UI.toast(`${p.name} ist weg, der Autopilot übernimmt`);
      else if (news && p.bot && !bot) UI.toast(`${name} ist wieder da`);
      Object.assign(p, { name, color, bot: bot ? {} : null });
      if (!this.players.includes(p)) this.players.push(p);
    }
    this.players.splice(0, this.players.length, ...this.players.filter((p) => list.some(([id]) => id === p.id)));
  }

  _diver(t, id, d) {
    const p = this.players.find((q) => q.id === id), s = unpackSafe(d);
    if (!p || p === SIM.me || !s) return;
    const place = s.inside ? -1 : s.ride;
    if (place !== p.last) { p.track.clear(); p.last = place; }
    p.track.push(t, s);
    p.s.eq.suit = d[9] || 0;
  }

  _animals(t, [singles, schools]) {
    for (const a of singles) {
      const e = F.list[a[0]];
      if (!e) continue;
      if (!e.track || this.time - e.heard > LOST_ANIMAL) { e.track = new Track(); e.fresh = true; }
      e.track.push(t, unpackAnimal(a));
      e.heard = this.time;
    }
    for (const [n, hx, hy, hz, gx, gy, gz, cx, cy, cz, mode] of schools || []) {
      const q = F.groups[n];
      if (!q) continue;
      q.home.set(hx / 10, hy / 10, hz / 10);
      q.goal.set(gx / 10, gy / 10, gz / 10);
      q.mode = mode;
      q.net = { c: V(cx / 10, cy / 10, cz / 10), at: this.time };
    }
  }

  // ---------------------------------------------------------------- Zeitschritt

  ask(type, data) {
    this.acts.push([type, data]);
    this.urgent = true;
  }

  pre(dt) {
    this.time += dt;
    const now = this.clock.advance(dt);
    for (const p of this.players) {
      if (p === SIM.me) continue;
      const s = p.track.at(now);
      if (!s) continue;
      p.s.inside = s.inside;
      p.s.base = s.base;
      p.s.ride = s.ride;
      p.lamp = s.lamp;
      pose(p, s);
    }
  }

  follow(dt) {
    this._fauna(SIM.follow(dt), dt);
  }

  _fauna(ps, dt) {
    const now = this.clock.t;
    F.seen = null;
    for (const q of F.groups) {
      if (q.s.beh === 'school') { this._school(q, ps, dt); continue; }
      q.off = false;
      for (const e of q.m) {
        const s = e.track && this.time - e.heard < LOST_ANIMAL ? e.track.at(now) : null;
        if (!s) { e.p.y = -500; continue; }
        const [x, y, z, gl, am, rate, puff] = s.v;
        v.set(x, y, z);
        if (e.fresh || e.p.y < -400) { e.fresh = false; e.p.copy(v); }
        if (dt > 0) e.v.lerp(e.p.sub(v).multiplyScalar(-1 / dt), 1 - Math.exp(-8 * dt));
        e.p.copy(v);
        Object.assign(e, { gl, am, rate, puff, st: s.st, sees: s.sees, P: F.near(ps, e.p) });
        e.ph += rate * dt;
      }
    }
  }

  /** Schwärme schwimmen auf jedem Gerät selbst und folgen dabei Ziel und Mitte des Gastgebers. */
  _school(q, ps, dt) {
    if (!q.net || this.time - q.net.at > LOST_SCHOOL) {
      if (!q.off) for (const e of q.m) e.p.y = -500;
      q.off = true;
      return;
    }
    if (q.off) {
      q.off = false;
      for (const e of q.m) { e.p.set(q.net.c.x + (Math.random() - 0.5) * 5, q.net.c.y + (Math.random() - 0.5) * 2, q.net.c.z + (Math.random() - 0.5) * 5); e.v.set(0, 0, 0.1); }
    }
    v.set(0, 0, 0);
    let n = 0;
    for (const e of q.m) if (e.p.distanceTo(q.home) < 45) { v.add(e.p); n++; }
    v.multiplyScalar(-1 / (n || 1)).add(q.net.c);
    const k = v.length() > 16 ? 1 : Math.min(1, 0.35 * dt), P = F.near(ps, q.home);
    for (const e of q.m) {
      if (n) e.p.addScaledVector(v, k);
      e.P = P;
      F.BEH.school(e, dt, P, q);
      F.move(e, dt, S.solids);
    }
  }

  post(dt) {
    this.sinceSend += dt;
    if (this.sinceSend < SEND && !(this.urgent && this.sinceSend >= URGENT)) return;
    this.sinceSend = 0;
    this.urgent = false;
    this.send(['c', Math.round(this.time * 1000) / 1000, packDiver(SIM.me), SIM.me.seq, this.acts.splice(0)]);
  }
}

/** Ein Modul kann unterwegs sein, bevor es hier steht; die Station wird deshalb nicht geprüft. */
function unpackSafe(d) {
  const base = TS.station.bases[d[7]] ? d[7] : 0;
  return unpackDiver([...d.slice(0, 7), base, ...d.slice(8)]);
}
