// Partie beim Gastgeber: rechnet die maßgebliche Welt, führt die Taucher der Mitspieler nach, prüft ihre Anfragen und
// verteilt Lagemeldungen (etwa 10 je Sekunde) und Ereignisse. Es wird nur geschickt, was sich geändert hat.
import { packAnimal, packDiver, packSchool, unpackDiver } from './codec.js';
import { diverTrack, NetClock, pose } from './puppet.js';

const { sim: SIM, station: S, fauna: F, game: G, ui: UI } = TS;
const SEND = 0.1;                // Sekunden zwischen zwei Lagemeldungen
const URGENT = 0.045;            // schneller, wenn etwas passiert ist
const FAUNA = 0.2;               // Tiere in der Nähe
const SCHOOLS = 5;               // Schwärme in jeder fünften Tiermeldung
const SLOW = 2;                  // Uhrzeit, Strom und Wachstum
const SEE = 75;                  // so weit werden Einzeltiere übertragen
const SEE_FAR = 130;             // Schwärme
const SEE_GIANT = 240;
const LIMIT = 4;                 // Figuren je Partie
const LOCAL = ['dark'];          // Rückmeldungen, die jedes Gerät selbst erzeugt

const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;

/** Ein Mitspieler aus Sicht des Gastgebers; bewegt dessen Figur. */
class Peer {
  constructor(session, id, p) {
    this.session = session;
    this.id = id;                // Nummer im Raum; p.id ist die Nummer der Figur
    this.p = p;
    this.clock = new NetClock();
    this.track = diverTrack();
    this.says = [];
    this.me = this.own = '';
    this.round = 0;
    this.last = null;
    this.seen = performance.now();
    p.bot = null;
    p.say = (type, ...data) => {
      if (LOCAL.includes(type)) return;
      if (type === 'rescue' || type === 'force' || type === 'ride') this._jump();
      this.says.push([type, ...data]);
      session.hurry();
    };
  }

  _jump() {
    this.track.clear();
    this.last = null;
  }

  receive([, t, state, seq, acts]) {
    this.seen = performance.now();
    const { p } = this;
    // Nach einer Rettung gelten nur Meldungen, die sie schon berücksichtigen
    if (!Number.isFinite(t) || seq !== p.seq) return;
    this.clock.receive(t);
    const s = unpackDiver(state);
    // Mitfahrende sitzen dort, wo das Boot ist; ihre gemeldete Lage zählt nicht
    if (s && (s.ride > 1 || (s.ride && TS.g.sub?.dock >= 0))) this.last = null;
    else if (s && s.ride === p.s.ride) {
      const [x, y, z] = s.v, l = this.last;
      if (l && Math.hypot(x - l.x, y - l.y, z - l.z) > 9 + (t - l.t) * 14) { this.pull(); return; }
      this.last = { x, y, z, t };
      // Für Reichweiten zählt die neueste gemeldete Lage, nicht die geglättete
      p.P.set(x, y, z);
      if (s.lamp !== p.lamp) { p.lamp = s.lamp && p.s.en > 0; p.blink = true; }
    }
    if (Array.isArray(acts)) for (const [type, data] of acts.slice(0, 40)) this._act(type, data);
    if (s && s.inside === p.s.inside && s.ride === p.s.ride) this.track.push(t, s);
  }

  _act(type, data) {
    const { p } = this;
    const ok = SIM.act(p, type, data && typeof data === 'object' ? data : {});
    if (type === 'enter' || type === 'leave') {
      this.track.clear();
      if (!ok) this.pull();
    }
    if (ok) G.touch();
  }

  /** Holt die Figur an die Stelle zurück, die der Gastgeber kennt. */
  pull() {
    const { p } = this, { s } = p;
    p.seq++;
    const m = SIM.homeMod(s), l = this.track.list.at(-1);
    const pos = s.inside ? SIM.placeIn(S.mods.find((q) => q.b === s.base) || m, p.id) : l ? l.v.slice(0, 3) : SIM.exitSpot(m, p.yaw);
    p.P.set(...pos);
    p.say('force', { inside: s.inside, base: s.base, ride: s.ride, pos, seq: p.seq });
  }

  drive(dt) {
    const s = this.track.at(this.clock.advance(dt));
    if (s && s.inside === this.p.s.inside && s.ride === this.p.s.ride) pose(this.p, s);
  }
}

export class HostSession {
  /** send(id, text) verschickt an einen Mitspieler im Raum. */
  constructor(send) {
    this.send = send;
    this.peers = new Map();
    this.time = 0;
    this.sinceSend = 0;
    this.faunaT = 0;
    this.slowT = 0;
    this.events = [];
    this.sent = new Map();
    SIM.tap = (type, d) => {
      if (type === 'wake') this.slowT = 0;
      if (this.peers.size) this.events.push([type, ...d]);
      this.hurry();
    };
  }

  close() {
    SIM.tap = null;
  }

  hurry() {
    this.sinceSend = Math.max(this.sinceSend, SEND - URGENT);
  }

  // ---------------------------------------------------------------- Teilnehmer

  /** Nimmt jemanden auf. Wer zurückkommt, findet seine Figur beim Autopiloten wieder; ist alles voll, macht dieser Platz. */
  add(id, name, color) {
    const bots = SIM.players.filter((q) => q.bot);
    let p = bots.find((q) => q.name === name) || (SIM.players.length >= LIMIT ? bots[0] : null);
    if (!p) {
      if (SIM.players.length >= LIMIT) return false;
      let n = 1;
      while (SIM.byId(n)) n++;
      p = SIM.player(n, name, color, SIM.personal());
      const m = SIM.homeMod(p.s);
      p.s.base = p.s.home = m.b;
      p.P.set(...SIM.placeIn(m, n));
      SIM.players.push(p);
    }
    Object.assign(p, { name, color, motor: false, fast: false, scan: false });
    p.seq++;
    this.peers.set(id, new Peer(this, id, p));
    this._roster();
    return true;
  }

  /** Der Autopilot übernimmt für jemanden, der gegangen ist. */
  remove(id) {
    const peer = this.peers.get(id);
    if (!peer) return;
    this.peers.delete(id);
    peer.p.say = () => {};
    TS.bot.start(peer.p);
    UI.toast(`${peer.p.name} ist weg, der Autopilot übernimmt`);
    this._roster();
  }

  _roster() {
    for (const p of SIM.players) this.sent.delete(p.id);
    SIM.emit('roster', packRoster());
  }

  /** Vollständiger Zustand für einen Mitspieler, der gerade beitritt. */
  snapshot(id) {
    const peer = this.peers.get(id), { p } = peer, g = TS.g;
    peer.says.length = 0;
    peer.me = peer.own = '';
    return {
      you: p.id, seq: p.seq, t: this.time,
      world: { t: g.t, day: g.day, clock: g.clock, goal: g.goal, end: g.end, store: g.store, lex: g.lex, taken: g.taken, air: g.air, stat: g.stat, seen: g.seen, sub: g.sub, em: g.em },
      bases: S.bases.map((b) => b && { x: b.x, y: b.y, z: b.z, e: r1(b.e || 0), wet: r2(b.wet || 0) }),
      mods: S.mods.map((m) => ({ t: m.t, b: m.b, i: m.i, j: m.j, g: r2(m.d.g || 0) })),
      roster: packRoster(),
      divers: SIM.players.map((q) => [q.id, ...packDiver(q)]),
      personal: p.s,
      pos: [p.P.x, p.P.y, p.P.z], yaw: p.yaw,
    };
  }

  // ---------------------------------------------------------------- Zeitschritt

  pre(dt) {
    this.time += dt;
    for (const peer of this.peers.values()) peer.drive(dt);
  }

  post(dt) {
    this.sinceSend += dt;
    this.faunaT += dt;
    this.slowT -= dt;
    if (this.sinceSend >= SEND) this._distribute();
  }

  _changed(key, value) {
    const s = JSON.stringify(value);
    if (this.sent.get(key) === s) return false;
    this.sent.set(key, s);
    return true;
  }

  _distribute() {
    this.sinceSend = 0;
    const { events } = this, g = TS.g;
    this.events = [];
    if (!this.peers.size) { this.sent.clear(); return; }
    const divers = [];
    for (const p of SIM.players) {
      const d = [p.id, ...packDiver(p), p.s.eq.suit];
      if (this._changed(p.id, d)) divers.push(d);
    }
    const world = {};
    if (this.slowT <= 0) {
      this.slowT = SLOW;
      world.c = [r2(g.t), g.day, r2(g.clock)];
      world.e = S.bases.map((b) => r1(b?.e || 0));
      world.w = S.bases.map((b) => r2(b?.wet || 0));
      if (g.sub) world.b = [r1(g.sub.hp), r1(g.sub.en)];
      world.g = S.mods.filter((m) => m.t === 'gewaechs').map((m) => [...SIM.key(m), r2(m.d.g || 0)]);
    }
    if (this._changed('store', g.store)) world.s = g.store;
    const shared = JSON.stringify([r2(this.time), divers, Object.keys(world).length ? world : 0, events]).slice(1, -1);
    const fauna = this.faunaT >= FAUNA;
    if (fauna) this.faunaT = 0;
    for (const peer of this.peers.values()) {
      const { s } = peer.p;
      const me = JSON.stringify([s.hp, s.o2, s.en, s.food].map(r1)), own = JSON.stringify([s.bag, s.eq]);
      this.send(peer.id, `["u",${shared},${me === peer.me ? 0 : me},${own === peer.own ? 0 : own},${JSON.stringify(peer.says.splice(0))},${fauna ? JSON.stringify(this._fauna(peer)) : 0}]`);
      peer.me = me;
      peer.own = own;
    }
  }

  /** Tiere rund um einen Mitspieler: [Einzeltiere, Schwärme oder 0]. */
  _fauna(peer) {
    const { P } = peer.p, singles = [], schools = peer.round++ % SCHOOLS ? 0 : [];
    for (const q of F.groups) {
      if (q.off) continue;
      if (q.s.beh === 'school') {
        if (schools && q.home.distanceTo(P) < SEE_FAR) schools.push(packSchool(q));
        continue;
      }
      for (const e of q.m) {
        const d = e.p.distanceTo(P);
        // Entferntes reicht halb so oft
        if (d < (q.k === 'riese' ? SEE_GIANT : SEE) && (d < 40 || (peer.round + e.n) % 2)) singles.push(packAnimal(e));
      }
    }
    return [singles, schools];
  }
}

const packRoster = () => SIM.players.map((p) => [p.id, p.name, p.color, p.bot ? 1 : 0]);
