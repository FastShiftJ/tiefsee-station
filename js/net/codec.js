// Übertragungsformat: Lage von Tauchern und Tieren als Zahlenlisten, dazu die Kennung der Weltversion.

/** Muss bei Gastgeber und Mitspielern gleich sein. Bei jeder Änderung am Protokoll erhöhen. */
export const PROTOCOL = 2;

/** Kurzfassung der Welt: Unterschiedliche Stände würden Rohstoffe, Korallen und Tiere vertauschen. */
export function worldMark() {
  const { world: W, fauna: F } = TS;
  const sum = W.nodes.reduce((a, o) => (a * 31 + Math.round(o.x * 4) + Math.round(o.z * 4) * 7) % 1000003, 0);
  return [PROTOCOL, W.nodes.length, Math.abs(sum), W.air.length, F.list.length, F.groups.length, TS.MODULES.length, TS.RECIPES.length, Object.keys(TS.LEX).length, TS.GOALS.length].join('.');
}

const BIT = { inside: 1, lamp: 2, scan: 4, motor: 8, fast: 16, moving: 32 };
const SCALE = [100, 100, 100, 1000, 1000, 20];
const int = (v, k) => Math.round(v * k);

/** [x, y, z, Blick waagerecht, Blick senkrecht, Tempo, Zustände, Station, Platz im Boot] */
export function packDiver(p) {
  let bits = 0;
  for (const k in BIT) if (k === 'inside' ? p.s.inside : p[k]) bits |= BIT[k];
  return [p.P.x, p.P.y, p.P.z, p.yaw % (Math.PI * 2), p.pitch, p.speed].map((v, i) => int(v, SCALE[i])).concat(bits, p.s.base, p.s.ride);
}

/** Liefert { v: [x, y, z, yaw, pitch, speed], base, ride, Zustände } oder null bei unbrauchbaren Werten. */
export function unpackDiver(p) {
  if (!Array.isArray(p) || p.length < 9 || !p.every(Number.isFinite)) return null;
  const s = { v: p.slice(0, 6).map((v, i) => v / SCALE[i]), base: p[7], ride: p[8] >= 1 && p[8] <= 4 ? p[8] | 0 : 0 };
  for (const k in BIT) s[k] = !!(p[6] & BIT[k]);
  const [x, y, z, , pitch, speed] = s.v;
  return Math.abs(x) < 330 && y > -265 && y < 6 && z > -490 && z < 190 && Math.abs(pitch) < 1.6 && speed >= 0 && speed < 20 && TS.station.bases[s.base] ? s : null;
}

/** Einzeltier: [Nummer, x, y, z, Leuchten, Ausschlag, Takt, Fülle, Zustand] */
export const packAnimal = (e) => [e.n, int(e.p.x, 20), int(e.p.y, 20), int(e.p.z, 20), int(e.gl, 50), int(e.am, 200), int(e.rate || 0, 20), int(e.puff, 50), (e.sees ? 1 : 0) | (e.st << 1)];
export const unpackAnimal = ([, x, y, z, gl, am, rate, puff, st]) => ({ v: [x / 20, y / 20, z / 20, gl / 50, am / 200, rate / 20, puff / 50], sees: st & 1, st: st >> 1 });

/** Schwarm: [Nummer, Heimat, Ziel, Mitte, Formation]. Die einzelnen Fische rechnet jedes Gerät selbst. */
export function packSchool(G) {
  let x = 0, y = 0, z = 0, n = 0;
  for (const e of G.m) if (e.p.distanceTo(G.home) < 45) { x += e.p.x; y += e.p.y; z += e.p.z; n++; }
  n ||= 1;
  return [G.n, ...[G.home.x, G.home.y, G.home.z, G.goal.x, G.goal.y, G.goal.z, x / n, y / n, z / n].map((v) => int(v, 10)), G.mode];
}

export const cleanName = (n) => String(n ?? '').replace(/[\p{C}]/gu, '').trim().slice(0, 16) || 'Taucher';
export const cleanColor = (c) => (TS.divers.COLORS.some(([hex]) => hex === c) ? c : TS.divers.COLORS[0][0]);
