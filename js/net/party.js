// Gruppe: verbindet den Raum im Netz mit Lobby und Partie. Der Gastgeber verwaltet Teilnehmer, Vorgaben und Start,
// Mitspieler folgen ihm. In einer gemeinsamen Partie wird nichts gespeichert.
//   Mitspieler → Gastgeber: hi {v,name,color} · me {name,color} · in · out · c … (Lage und Anfragen)
//   Gastgeber → Mitspieler: lobby {players,options,running} · start Zustand · stop · no Text · u … (Lage)
import { Emitter } from '../core/emitter.js';
import { cleanColor, cleanName, worldMark } from './codec.js';
import { HostSession } from './hostSession.js';
import { RemoteSession } from './remoteSession.js';
import { ClientRoom, HostRoom } from './room.js';

const { game: G, sim: SIM } = TS;
const SILENT_PEER = 25;          // Sekunden ohne Lebenszeichen, nach denen ein Mitspieler als gegangen gilt
const SILENT_HOST = 20;
const KEY = 'tiefsee-station.taucher';
const VERSION_TEXT = 'Eure Spielversionen unterscheiden sich. Ladet beide die Seite neu und versucht es noch einmal.';

/** Name und Farbe sind Einstellungen und bleiben im Browser, der Spielverlauf nicht. */
function loadMe() {
  let me = {};
  try { me = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* ohne Speicher gelten die Vorgaben */ }
  return { name: me.name ? cleanName(me.name) : '', color: cleanColor(me.color) };
}

/** Ereignisse: change · start · stop · notice {text} · lost {text, playing} */
export class Party extends Emitter {
  constructor() {
    super();
    this.me = loadMe();
    this._reset();
    this.error = '';
    this.lastCode = '';
  }

  _reset() {
    this.role = null;            // null | 'host' | 'client'
    this.busy = null;            // 'host' | 'join' während des Verbindungsaufbaus
    this.room = null;
    this.players = [];           // [{ id, name, color }], Gastgeber zuerst
    this.options = { start: 'neu' };
    this.running = false;
    this.session = null;
  }

  get active() { return !!this.role; }
  get code() { return this.room?.code || ''; }
  get id() { return this.room?.id ?? 0; }
  get link() { return `${location.origin}${location.pathname}?room=${this.code}`; }
  get others() { return this.players.filter((p) => p.id !== this.id); }

  // ---------------------------------------------------------------- Verbindung

  async host() {
    const room = await this._connect('host', () => HostRoom.create());
    if (!room) return;
    this.players = [{ id: 0, name: cleanName(this.me.name), color: this.me.color }];
    room.on('close', ({ id }) => this._gone(id));
    room.on('message', ({ id, msg }) => this._fromClient(id, msg));
    this.emit('change');
  }

  async join(code) {
    const room = await this._connect('join', () => ClientRoom.join(code));
    if (!room) return;
    room.on('message', ({ msg }) => this._fromHost(msg));
    room.send(['hi', { v: worldMark(), ...this.me }]);
    this.emit('change');
  }

  async _connect(kind, open) {
    this.leave();
    this.error = '';
    this.busy = kind;
    const ticket = this.ticket = {};
    this.emit('change');
    let room = null, error = '';
    try {
      room = await open();
    } catch (err) {
      error = err.message;
    }
    // Zwischendurch abgebrochen: die späte Verbindung gleich wieder schließen
    if (this.ticket !== ticket) { room?.destroy(); return null; }
    this.busy = null;
    if (!room) {
      this.error = error;
      this.emit('change');
      return null;
    }
    this.role = kind === 'host' ? 'host' : 'client';
    this.room = room;
    this.lastCode = room.code;
    room.on('lost', ({ reason }) => this._lost(reason));
    return room;
  }

  /** Raum verlassen oder schließen; bricht auch einen laufenden Verbindungsaufbau ab. */
  leave() {
    this.ticket = null;
    clearTimeout(this.meTimer);
    this.room?.destroy();
    this._reset();
  }

  _lost(reason) {
    const host = this.role === 'host', playing = !!this.session;
    const text = reason === 'hostleft' ? 'Der Gastgeber hat den Raum verlassen.'
      : host ? 'Die Verbindung zum Vermittler ist abgerissen, der Raum ist geschlossen.' : 'Die Verbindung zum Gastgeber ist abgerissen.';
    // Der Gastgeber taucht in einer laufenden Partie allein weiter, die anderen übernimmt der Autopilot
    if (host && this.session) for (const id of [...this.session.peers.keys()]) this.session.remove(id);
    this.leave();
    this.error = text;
    this.emit('lost', { text, playing, host });
  }

  // ---------------------------------------------------------------- Eigene Angaben

  /** Name oder Farbe geändert; kurz warten, damit nicht jeder Buchstabe verschickt wird. */
  updateMe(change) {
    Object.assign(this.me, change);
    try { localStorage.setItem(KEY, JSON.stringify(this.me)); } catch { /* dann eben nur für jetzt */ }
    if (!this.active) return;
    clearTimeout(this.meTimer);
    this.meTimer = setTimeout(() => {
      if (!this.active) return;
      if (this.role === 'client') this.room.send(['me', this.me]);
      else this._person(0, this.me);
    }, 250);
  }

  setOption(name, value) {
    this.options[name] = value;
    this._share();
  }

  // ---------------------------------------------------------------- Gastgeber

  _person(id, { name, color }) {
    const p = this.players.find((q) => q.id === id);
    let wish = cleanName(name);
    // Gleiche Namen unterscheidbar machen
    for (let n = 2; this.players.some((q) => q !== p && q.name === wish); n++) wish = `${cleanName(name).slice(0, 14)} ${n}`;
    if (p) Object.assign(p, { name: wish, color: cleanColor(color) });
    else this.players.push({ id, name: wish, color: cleanColor(color) });
    this._share();
  }

  _share() {
    this.room.broadcast(['lobby', { players: this.players, options: this.options, running: this.running }]);
    this.emit('change');
  }

  _fromClient(id, msg) {
    if (!Array.isArray(msg)) return;
    const [type, data] = msg;
    const known = this.players.some((p) => p.id === id);
    if (type === 'c') this.session?.peers.get(id)?.receive(msg);
    else if (type === 'hi' && !known) {
      if (data?.v !== worldMark()) {
        this.room.send(id, ['no', VERSION_TEXT]);
        setTimeout(() => this.room?.kick(id), 600);
        return;
      }
      this._person(id, data);
      this._admit(id);
    } else if (!known) return;
    else if (type === 'me' && data) this._person(id, data);
    else if (type === 'in') this._admit(id);
    else if (type === 'out') this._retire(id);
  }

  _gone(id) {
    if (!this.players.some((p) => p.id === id)) return;
    this._retire(id);
    this.players = this.players.filter((p) => p.id !== id);
    this._share();
  }

  /** Nimmt jemanden in die laufende Partie auf. */
  _admit(id) {
    const s = this.session;
    if (!s || s.peers.has(id)) return;
    const { name, color } = this.players.find((p) => p.id === id);
    if (s.add(id, name, color)) this._sendStart(id);
  }

  /** Jemand verlässt die Partie, bleibt aber vielleicht im Raum. */
  _retire(id) {
    this.session?.remove(id);
  }

  _sendStart(id) {
    this.room.send(id, ['start', this.session.snapshot(id)]);
  }

  /** Startet die Partie für alle im Raum. */
  launch() {
    if (this.role !== 'host' || this.session) return;
    const { room, players: [mine] } = this;
    const state = (this.options.start === 'eigen' && G.mySave()) || G.fresh();
    this.session = new HostSession((id, text) => room.sendText(id, text));
    Object.assign(SIM.me, { id: 0, name: mine.name, color: mine.color, seq: 0 });
    G.begin(state, 'host', [SIM.me], this.session);
    this.running = true;
    for (const { id, name, color } of this.others) if (this.session.add(id, name, color)) this._sendStart(id);
    this._share();
    this.emit('start');
  }

  // ---------------------------------------------------------------- Mitspieler

  _fromHost(msg) {
    if (!Array.isArray(msg)) return;
    const [type, data] = msg;
    if (type === 'u') this.session?.receive(msg);
    else if (type === 'lobby') {
      Object.assign(this, { players: data.players, options: data.options, running: data.running });
      this.emit('change');
    } else if (type === 'start') {
      const { room } = this;
      if (this.session) this._finish();
      this.session = new RemoteSession(data, (m) => room.send(m));
      this.running = true;
      G.begin(this.session.state(), 'client', this.session.players, this.session);
      this.emit('start');
    } else if (type === 'stop') {
      this.running = false;
      if (this.session) { this._finish(); this.emit('stop'); } else this.emit('change');
    } else if (type === 'no') {
      this.leave();
      this.error = String(data);
      this.emit('lost', { text: this.error });
    }
  }

  /** In die laufende Partie einsteigen. */
  enter() {
    this.room.send(['in']);
  }

  // ---------------------------------------------------------------- Partie

  _finish() {
    this.session?.close();
    this.session = null;
  }

  /** Partie beenden: Beim Gastgeber ist sie für alle vorbei, Mitspieler verlassen nur sie, nicht den Raum. */
  quit() {
    if (!this.session) return;
    this._finish();
    if (this.role === 'client') { this.room.send(['out']); this.emit('change'); return; }
    this.running = false;
    this.room.broadcast(['stop']);
    this._share();
  }

  /** Überwacht während der Partie, ob alle noch antworten. */
  watch() {
    const s = this.session;
    if (!s) return;
    if (this.role === 'client') {
      if (s.silence > SILENT_HOST) this._lost('silent');
      else if (s.silence > 3) this.emit('notice', { text: 'Verbindung zum Gastgeber stockt' });
      return;
    }
    for (const [id, p] of s.peers) {
      if (performance.now() - p.seen < SILENT_PEER * 1000) continue;
      this.room.kick(id);
      this._gone(id);
    }
  }
}
