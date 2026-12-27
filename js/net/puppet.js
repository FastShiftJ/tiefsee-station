// Nachgeführte Figuren und Tiere: Netzuhr mit anpassungsfähigem Puffer und Überblendung zwischen zwei Meldungen.
const { angDiff, clamp, damp } = TS;

/**
 * Schätzt die Zeit der Gegenstelle und läuft ihr mit einem kleinen Rückstand hinterher, damit immer zwei
 * Lagemeldungen zum Überblenden vorliegen. Unregelmäßige Leitungen (HTTP) vergrößern den Rückstand von selbst.
 */
export class NetClock {
  constructor() {
    this.t = null;
    this.latest = 0;
    this.since = 0;
    this.gap = 0.1;
    this.delay = 0.2;
  }

  receive(t) {
    if (this.t === null) this.t = t - this.delay;
    else if (this.since > 0) this.gap = Math.max(Math.min(this.since, 1.2), this.gap * 0.985);
    this.latest = Math.max(this.latest, t);
    this.since = 0;
  }

  advance(dt) {
    if (this.t === null) return 0;
    this.since += dt;
    this.delay = damp(this.delay, clamp(this.gap * 1.2 + 0.04, 0.14, 0.9), 1.5, dt);
    const err = this.latest + Math.min(this.since, this.gap) - this.delay - this.t;
    this.t = Math.abs(err) > 1.5 ? this.t + err : this.t + dt * (1 + clamp(err * 2, -0.7, 0.7));
    return this.t;
  }
}

/** Zeitreihe von Lagemeldungen { v: Zahlen, … }. angles nennt die Stellen, die als Winkel überblendet werden. */
export class Track {
  constructor(angles = []) {
    this.angles = angles;
    this.list = [];
  }

  push(t, s) {
    const last = this.list[this.list.length - 1];
    if (last && t <= last.t) return;
    // Nach einer Pause stand die Figur still: Bewegung erst kurz vor der neuen Meldung beginnen
    if (last && t - last.t > 0.6) this.list.push({ ...last, t: t - 0.1 });
    this.list.push({ ...s, t });
    if (this.list.length > 40) this.list.shift();
  }

  clear() {
    this.list.length = 0;
  }

  /** Zustand zum Zeitpunkt t mit überblendeten Zahlen oder null ohne Meldung. */
  at(t) {
    const { list } = this;
    if (!list.length) return null;
    while (list.length > 2 && list[1].t <= t) list.shift();
    const a = list[0], b = list[1];
    if (!b || t <= a.t) return a;
    const span = b.t - a.t;
    // Kleine Lücken überbrückt die Fortschreibung, danach bleibt die Figur stehen
    const k = Math.min((t - a.t) / span, 1 + 0.12 / span);
    // Sprünge (Luke, Rettung) nicht überblenden
    if (Math.hypot(b.v[0] - a.v[0], b.v[1] - a.v[1], b.v[2] - a.v[2]) > 4 + span * 16) return k < 1 ? a : b;
    const v = a.v.map((n, i) => (this.angles.includes(i) ? n + angDiff(n, b.v[i]) * k : n + (b.v[i] - n) * k));
    return { ...(k < 1 ? a : b), v };
  }
}

export const diverTrack = () => new Track([3, 4]);

/** Überträgt eine Lagemeldung auf einen Taucher. */
export function pose(p, s) {
  const [x, y, z, yaw, pitch, speed] = s.v;
  p.P.set(x, y, z);
  p.yaw = yaw;
  p.pitch = pitch;
  p.speed = Math.max(0, speed);
  p.scan = s.scan;
  p.motor = s.motor;
  p.fast = s.fast;
  p.moving = s.moving;
  TS.sim.aim(p);
}
