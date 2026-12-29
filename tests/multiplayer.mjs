// Mehrspielertest mit echtem Vermittler (wrangler dev --local) und echten Browsern (Playwright).
// Aufruf: npm test                     alle Abläufe
//         node tests/multiplayer.mjs http   nur einer: ws | http | gemischt | voll | eigen | boot
// Braucht Playwright: npm install --no-save playwright && npx playwright install chromium
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

let chromium;
try {
  ({ chromium } = createRequire(import.meta.url)('playwright'));
} catch {
  console.error('Playwright fehlt: npm install --no-save playwright && npx playwright install chromium');
  process.exit(1);
}

const PORT = Number(process.env.PORT || 8899), BASE = `http://localhost:${PORT}/`;
const wanted = process.argv.slice(2);
const NAMES = ['Anna', 'Ben', 'Cem', 'Dora', 'Emil'];
let bad = 0, good = 0;

// ---------------------------------------------------------------- Werkzeug

const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });

async function startWorker() {
  const w = spawn('npx', ['wrangler', 'dev', '--local', '--port', String(PORT), '--inspector-port', '0', '--persist-to', mkdtempSync(join(tmpdir(), 'tiefsee-'))], { stdio: ['ignore', 'pipe', 'pipe'], detached: true, env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' } });
  let log = '';
  w.stdout.on('data', (d) => { log += d; });
  w.stderr.on('data', (d) => { log += d; });
  for (let i = 0; i < 120; i++) {
    try { if ((await fetch(`${BASE}api/room/PING`)).status === 404) return w; } catch { /* startet noch */ }
    await sleep(500);
  }
  throw new Error(`wrangler startet nicht:\n${log}`);
}

/** Eine Person mit eigenem Browserprofil. net: 'ws' | 'http' (ohne WebSocket) */
class Person {
  static async open(t, browser, name, net, query = '') {
    const p = new Person();
    Object.assign(p, { t, name, net, browser });
    p.ctx = await browser.newContext({ viewport: { width: 640, height: 420 } });
    await p.ctx.addInitScript(([n, http]) => {
      if (!localStorage.getItem('tiefsee-station.taucher')) localStorage.setItem('tiefsee-station.taucher', JSON.stringify({ name: n, color: { Anna: '#FF7A1A', Ben: '#22C7C0', Cem: '#FFD23F', Dora: '#FF5D73' }[n] || '#4AA3FF' }));
      if (http) window.WebSocket = class { constructor() { throw new Error('gesperrt'); } };
      // Nur Netz und Regeln zählen hier: Zeichenbefehle auslassen, damit fünf Browser nebeneinander flüssig laufen
      for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[k] = () => {};
    }, [name, net === 'http']);
    p.page = await p.ctx.newPage();
    p.page.on('pageerror', (e) => t.check(false, `${name}: Skriptfehler ${e.stack.slice(0, 400)}`));
    p.page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) t.check(false, `${name}: Konsole ${m.text().slice(0, 400)}`); });
    await p.page.route(/googleapis|gstatic/, (r) => r.abort());
    await p.page.goto(BASE + query);
    await p.page.waitForFunction(() => window.TS?.net && !document.body.classList.contains('loading'), null, { timeout: 60000 });
    return p;
  }

  do(f, arg) { return this.page.evaluate(f, arg); }

  async until(what, f, arg, timeout = 12000) {
    try {
      await this.page.waitForFunction(f, arg, { timeout, polling: 60 });
      this.t.check(true, `${this.name}: ${what}`);
      return true;
    } catch {
      this.t.check(false, `${this.name}: ${what}`);
      return false;
    }
  }

  close() { return this.ctx.close(); }
}

class Run {
  constructor(name) { this.name = name; this.lines = []; }

  check(ok, msg) {
    this.lines.push(`  ${ok ? 'ok    ' : 'FEHLER'} ${msg}`);
    if (ok) good++; else { bad++; process.exitCode = 1; }
  }
}

// Kurzbefehle, die in der Seite laufen
const go = ([x, y, z]) => TS.game.dbg.set({ pos: [x, y, z], yaw: 0, pitch: -0.5 });
const hatch = () => { const p = TS.station.pos(TS.station.mods[0]); return [p[0], p[1] + 1, p[2] + 5]; };
const leaveStation = () => TS.game.dbg.leave(TS.station.mods[0]);
/** Schwimmt in Etappen, die der Gastgeber als Bewegung anerkennt. */
const travel = async (to) => {
  const { P, set } = TS.game.dbg;
  for (;;) {
    const d = [to[0] - P.x, to[1] - P.y, to[2] - P.z], l = Math.hypot(...d);
    if (l < 7) { set({ pos: to }); return; }
    set({ pos: [P.x + d[0] / l * 7, P.y + d[1] / l * 7, P.z + d[2] / l * 7] });
    await new Promise((r) => { setTimeout(r, 180); });
  }
};
const nearest = (k) => { const p = TS.station.pos(TS.station.mods[0]); return TS.world.nodes.filter((o) => o.k === k && TS.g.taken[o.id] === undefined).sort((a, b) => Math.hypot(a.x - p[0], a.z - p[2]) - Math.hypot(b.x - p[0], b.z - p[2])).slice(0, 4).map((o) => [o.id, o.x, o.y, o.z]); };

async function setup(t, browser, nets) {
  const host = await Person.open(t, browser, 'Anna', nets[0]);
  await host.page.click('#sCrew');
  await host.page.click('#create-room');
  await host.until('Raum offen', () => TS.net.code.length === 4);
  const code = await host.do(() => TS.net.code);
  t.check(/^[A-Z0-9]{4}$/.test(code) && await host.do(() => document.getElementById('room-link').value) === `${BASE}?room=${code}`, `Code ${code} und Einladungslink`);
  // Nacheinander beitreten, damit die Nummern feststehen: Ben 1, Cem 2, Dora 3
  const guests = [];
  for (const [i, net] of nets.slice(1).entries()) {
    guests.push(await Person.open(t, browser, NAMES[i + 1], net, `?room=${code}`));
    await host.until(`${NAMES[i + 1]} ist da`, (n) => TS.net.party.players.length === n, i + 2, 20000);
  }
  const all = [host, ...guests];
  await Promise.all(all.map((p) => p.until(`sieht ${all.length} Taucher in der Lobby`, (n) => TS.net.party.players.length === n, all.length, 20000)));
  for (const p of all) {
    const mode = await p.do(() => TS.net.party.room.transport);
    t.check(mode === 'ws' ? p.net === 'ws' : p.net === 'http', `${p.name}: Verbindung über ${mode}`);
  }
  return { host, guests, all, code };
}

async function launch(all) {
  await all[0].page.click('#launch');
  await Promise.all(all.map((p) => p.until('Partie läuft', (n) => TS.game.playing && TS.sim.players.length === n, all.length, 20000)));
  // Der Ablauf dauert länger als eine Flasche Luft
  await all[0].do(() => { clearInterval(TS.air); TS.air = setInterval(() => { for (const p of TS.sim.players) p.s.o2 = TS.TANK[p.s.eq.tank]; }, 500); });
  await Promise.all(all.map((p) => p.do(() => { if (!document.getElementById('dialog').hidden) document.querySelector('#dgB button').click(); })));
}

// ---------------------------------------------------------------- Abläufe

/** Kompletter Ablauf mit Aktionen in beide Richtungen. */
async function full(t, browser, nets) {
  const { host, guests, all, code } = await setup(t, browser, nets);
  const [ben, cem] = guests;

  // Lobby: Tabwechsel trennt nicht, Tippen löst nichts aus
  await host.do(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await sleep(300);
  await host.do(() => { delete document.hidden; });
  t.check(await host.do(() => TS.net.code.length === 4), 'Tabwechsel in der Lobby trennt nicht');
  await ben.page.fill('#my-name', '');
  await ben.page.type('#my-name', 'Benfe');
  await host.until('sieht neuen Namen', () => TS.net.party.players.some((p) => p.name === 'Benfe'));

  await launch(all);
  t.check(await ben.do(() => TS.sim.me.name) === 'Benfe', 'Ben heißt in der Partie Benfe');
  t.check((await Promise.all(guests.map((p) => p.do(() => TS.g.inside && TS.station.mods.length === 1)))).every(Boolean), 'Alle starten in der Kapsel');

  // Eigene Bewegung sofort, bei den anderen kurz danach
  await Promise.all([host, ben, cem].map((p) => p.do(leaveStation)));
  await Promise.all([host, ben, cem].map((p) => p.until('draußen', () => !TS.g.inside)));
  await host.until('sieht Ben und Cem draußen', () => TS.sim.others().slice(0, 2).every((p) => !p.s.inside));
  await ben.page.click('#gl', { force: true }).catch(() => {});
  const before = await ben.do(() => [TS.game.dbg.P.x, TS.game.dbg.P.z]);
  await ben.page.keyboard.down('KeyW');
  await sleep(1200);
  await ben.page.keyboard.up('KeyW');
  await sleep(1500);
  const pos = await ben.do(() => { const { P } = TS.game.dbg; return [P.x, P.y, P.z]; });
  t.check(Math.hypot(pos[0] - before[0], pos[2] - before[1]) > 1.5, 'Ben: Taste W bewegt die eigene Figur');
  for (const p of [host, cem]) {
    const q = await p.do(() => { const b = TS.sim.byId(1).P; return [b.x, b.y, b.z]; });
    const d = Math.hypot(...q.map((v, i) => v - pos[i]));
    t.check(d < 0.6, `${p.name}: Ben steht richtig (${d.toFixed(2)} m daneben)`);
  }

  // Sammeln: Ben, danach der Gastgeber
  const ore = await host.do(nearest, 'erz');
  await ben.do(travel, [ore[0][1], ore[0][2] + 1.5, ore[0][3] + 1]);
  await sleep(500);
  await ben.do((i) => TS.game.ask('node', { i }), ore[0][0]);
  await ben.until('Erz in der Tasche', () => TS.g.bag.erz === 1);
  for (const p of [host, cem]) await p.until('Bens Erz ist weg', (i) => TS.g.taken[i] !== undefined, ore[0][0]);
  t.check(await host.do(() => !TS.g.bag.erz && TS.sim.byId(1).s.bag.erz === 1), 'Taschen bleiben getrennt');
  await host.do(travel, [ore[1][1], ore[1][2] + 1.5, ore[1][3] + 1]);
  await host.do((i) => TS.game.ask('node', { i }), ore[1][0]);
  await ben.until('Erz des Gastgebers ist weg', (i) => TS.g.taken[i] !== undefined, ore[1][0]);

  // Beide greifen gleichzeitig zu: nur einer bekommt es
  const at = [ore[2][1], ore[2][2] + 1.5, ore[2][3] + 1];
  await Promise.all([ben, cem].map((p) => p.do(travel, at)));
  await sleep(600);
  await Promise.all([ben, cem].map((p) => p.do((i) => TS.game.ask('node', { i }), ore[2][0])));
  await sleep(1200);
  const sum = await Promise.all([ben, cem].map((p) => p.do(() => TS.g.bag.erz || 0)));
  t.check(sum[0] + sum[1] === 2, `Gleichzeitiger Griff: nur einer bekommt es (${sum})`);

  // Geschummelte Anfrage aus der Ferne
  const deep = await host.do(() => TS.world.nodes.find((o) => o.k === 'lumen').id);
  await ben.do((i) => { TS.game.ask('node', { i }); TS.game.ask('craft', { k: 'anzug4' }); TS.game.ask('constructor', {}); TS.game.ask('take', { k: '__proto__' }); }, deep);
  await sleep(700);
  t.check(await host.do((i) => TS.g.taken[i] === undefined && !TS.sim.byId(1).s.bag.lumen, deep), 'Anfrage außer Reichweite wird abgelehnt');

  // Zurück in die Station, einlagern, bauen
  await ben.do(travel, await ben.do(hatch));
  await sleep(400);
  await ben.do(() => TS.game.dbg.enter(TS.station.mods[0]));
  await host.until('Ben ist drin', () => TS.sim.byId(1).s.inside);
  await ben.do(() => TS.game.ask('storeall'));
  for (const p of [host, cem]) await p.until('sieht das Erz im Lager', () => TS.g.store.erz >= 1);
  await host.do(() => { for (const k in TS.ITEMS) TS.g.store[k] = 40; });
  await ben.until('sieht das volle Lager', () => TS.g.store.quarz === 40);
  await ben.do(() => TS.game.ask('build', { t: 'gang', b: 0, i: 1, j: 0 }));
  for (const p of all) await p.until('Bens Gang steht', () => TS.station.mods.length === 2 && !!TS.station.at(0, 1, 0));
  await host.do(() => TS.game.ask('build', { t: 'kraft', b: 0, i: 2, j: 0 }));
  await cem.until('Kraftwerk des Gastgebers steht', () => TS.station.at(0, 2, 0)?.t === 'kraft');
  await ben.do(() => TS.game.ask('craft', { k: TS.RECIPES.find((r) => r.set && r.set[0] === 'tank' && r.set[1] === 1).id }));
  await ben.until('hat die größere Flasche', () => TS.g.eq.tank === 1);
  t.check(await host.do(() => TS.g.eq.tank === 0 && TS.sim.byId(1).s.eq.tank === 1), 'Ausrüstung bleibt persönlich');
  await cem.do(() => TS.game.ask('remove', { m: [0, 2, 0] }));
  for (const p of [host, ben]) await p.until('Kraftwerk ist abgebaut', () => TS.station.mods.length === 2);

  // Lexikon und Ziele sind gemeinsam
  const k = await cem.do(() => { const e = TS.fauna.list.filter((q) => q.p.y > -400 && q.k !== 'riese').sort((a, b) => a.p.distanceTo(TS.game.dbg.P) - b.p.distanceTo(TS.game.dbg.P))[0]; return e && e.p.distanceTo(TS.game.dbg.P) < 40 ? e.k : null; });
  t.check(!!k, `Cem: sieht Tiere (${k})`);
  if (k) {
    await cem.do((q) => TS.game.ask('scan', { k: q }), k);
    for (const p of all) await p.until(`Lexikon kennt ${k}`, (q) => TS.g.lex[q] === 1, k);
  }
  const goal = await host.do(() => TS.g.goal);
  for (const p of guests) await p.until(`Ziel ${goal} gemeinsam`, (g) => TS.g.goal === g, goal);

  // Tiere stehen bei allen am selben Ort
  const animals = (p) => p.do(() => TS.fauna.list.filter((e) => e.s.beh !== 'school' && e.p.y > -400 && e.p.distanceTo(TS.game.dbg.P) < 60).map((e) => [e.n, e.p.x, e.p.y, e.p.z]));
  const [mine, theirs] = await Promise.all([animals(cem), host.do(() => TS.fauna.list.map((e) => [e.p.x, e.p.y, e.p.z]))]);
  const off = mine.map(([n, ...q]) => Math.hypot(...q.map((v, i) => v - theirs[n][i]))).sort((a, b) => a - b);
  t.check(off.length > 3 && off[Math.floor(off.length / 2)] < 1.5 && off.at(-1) < 6, `Tiere: ${off.length} verglichen, Median ${off[Math.floor(off.length / 2)]?.toFixed(2)} m, größte Abweichung ${off.at(-1)?.toFixed(2)} m`);

  // Menü hält die Partie nicht an, nichts wird gespeichert
  await host.do(() => TS.game.panel('menue'));
  const clock = await cem.do(() => TS.g.clock);
  const t0 = Date.now();
  await sleep(2500);
  const ran = await cem.do(() => TS.g.clock) - clock, real = (Date.now() - t0) / 1000;
  t.check(Math.abs(ran - real) < 0.9, `Menü beim Gastgeber hält nichts an (${ran.toFixed(1)} s in ${real.toFixed(1)} s)`);
  t.check(await host.do(() => /Raumcode/.test(document.getElementById('body').textContent) && !document.querySelector('[data-a=save]')), 'Menü zeigt Raumcode und keinen Speicherknopf');
  await host.do(() => TS.game.closePanel());
  await host.do(() => TS.game.save(true));
  t.check((await Promise.all(all.map((p) => p.do(() => localStorage.getItem('tiefsee-station.v1'))))).every((v) => v === null), 'Es wird nichts gespeichert');

  // Schaden entscheidet der Gastgeber, Rettung bringt zurück
  await cem.do(() => { TS.g.hp = 100; });
  await host.do(() => TS.sim.damage(TS.sim.byId(2), 30, 'Test'));
  await cem.until('Schaden kommt an', () => TS.g.hp > 60 && TS.g.hp < 78);
  await host.do(() => { const p = TS.sim.byId(2); p.s.bag.quarz = 6; TS.sim.damage(p, 500, 'Testgrund.'); });
  await cem.until('Rettung: wieder in der Kapsel', () => TS.g.inside && !TS.sim.me.dead && !document.getElementById('dialog').hidden && /Testgrund/.test(document.getElementById('dialog').textContent));
  t.check(await cem.do(() => TS.g.bag.quarz) === 3, 'Rettung kostet die halbe Tasche');
  await cem.do(() => document.querySelector('#dgB button').click());
  await cem.do(leaveStation);
  await host.until('Cem kann nach der Rettung wieder hinaus', () => !TS.sim.byId(2).s.inside);
  await cem.do(travel, await cem.do(hatch));
  await sleep(300);
  await cem.do(() => TS.game.dbg.enter(TS.station.mods[0]));

  // Ausruhen: erst wenn alle ruhen
  await host.do(travel, await host.do(hatch));
  await host.do(() => TS.game.dbg.enter(TS.station.mods[0]));
  await Promise.all([host, cem].map((p) => p.until('drin', () => TS.g.inside)));
  await host.until('Cem ist drin', () => TS.sim.byId(2).s.inside);
  const time = await host.do(() => TS.g.t);
  for (const p of all.slice(0, -1)) await p.do(() => TS.game.ask('rest'));
  await sleep(1300);
  t.check(Math.abs(await host.do(() => TS.g.t) - time) < 12, 'Einer wacht noch: die Zeit springt nicht');
  await all.at(-1).do(() => TS.game.ask('rest'));
  for (const p of all) await p.until('Zeit ist gesprungen', (q) => Math.abs(TS.g.t - q) > 30, time);

  // Weggang: Autopilot übernimmt, Rückkehr mit Tasche
  await host.do(() => { TS.sim.byId(1).s.bag.harz = 2; TS.sim.byId(1).s.eq.suit = 1; });
  await ben.until('Anzug kommt an', () => TS.g.eq.suit === 1);
  await ben.close();
  await host.until('Autopilot für Ben', () => !!TS.sim.byId(1).bot && TS.net.party.players.length < TS.sim.players.length, null, 35000);
  await cem.until('sieht Autopilot', () => !!TS.sim.byId(1).bot);
  await host.do(() => { TS.g.t = TS.atmo.DAY * 0.2; }); // nachts bleibt er drin
  await host.until('Autopilot taucht', () => !TS.sim.byId(1).s.inside, null, 45000);
  const again = await Person.open(t, browser, 'Benfe', ben.net, `?room=${code}`);
  await again.until('kommt zurück und hat seinen Anzug noch', () => TS.game.playing && TS.sim.me.id === 1 && TS.g.eq.suit === 1 && TS.station.mods.length === 2, null, 20000);
  await cem.until('Ben ist wieder da', () => !TS.sim.byId(1).bot);
  await sleep(500);
  const gap = await again.do(() => { const { P } = TS.game.dbg; return [P.x, P.y, P.z]; }), hp = await host.do(() => { const { P } = TS.sim.byId(1); return [P.x, P.y, P.z]; });
  t.check(Math.hypot(...gap.map((v, i) => v - hp[i])) < 2, 'Zurückgekehrter steht auf beiden Seiten gleich');

  // Partie verlassen, im Raum bleiben, wieder einsteigen
  await cem.do(() => { TS.net.askQuit(); document.querySelector('#dgB button').click(); });
  await host.until('Cem ist raus, aber im Raum', (n) => !!TS.sim.byId(2).bot && TS.net.party.players.length === n, all.length);
  await cem.page.click('#enter');
  await cem.until('steigt wieder ein', () => TS.game.playing && TS.sim.me.id === 2);

  // Tabwechsel in der Partie trennt sofort
  await cem.do(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); delete document.hidden; });
  t.check(await cem.do(() => !TS.game.playing && /Tab gewechselt/.test(document.getElementById('lobby').textContent)), 'Tabwechsel in der Partie trennt mit Hinweis');
  await host.until('bemerkt den Tabwechsel', () => !!TS.sim.byId(2).bot);

  // Gastgeber geht: Ende für alle
  await host.close();
  const rest = [again, ...guests.slice(2)];
  for (const p of rest) await p.until('Partie ist mit dem Gastgeber zu Ende', () => !TS.game.playing && /Gastgeber/.test(document.getElementById('room-error')?.textContent || ''), null, 30000);
  await Promise.all([...rest, cem].map((p) => p.close()));
}

/** Vier Taucher, der fünfte wird abgewiesen, große Nachrichten, Ende durch den Gastgeber. */
async function crowd(t, browser) {
  const { host, guests, all, code } = await setup(t, browser, ['ws', 'http', 'ws', 'ws']);
  const five = await Person.open(t, browser, 'Emil', 'ws', `?room=${code}`);
  await five.until('fünfter wird abgewiesen: „Raum ist voll“', () => /Raum ist voll/.test(document.getElementById('room-error')?.textContent || ''));
  const six = await Person.open(t, browser, 'Falk', 'http', `?room=${code}`);
  await six.until('auch über HTTP: „Raum ist voll“', () => /Raum ist voll/.test(document.getElementById('room-error')?.textContent || ''));
  await launch(all);
  // Viele Zwischenspeicher-Nachrichten und eine große (zerlegt)
  for (const p of guests) await p.do(() => { TS.net.big = 0; TS.net.party.room.on('message', ({ msg }) => { if (msg[0] === 'gross') TS.net.big = msg[1].length; }); });
  await host.do(() => TS.net.party.room.broadcast(['gross', '"ä\\'.repeat(60000)]));
  for (const p of guests) await p.until('180.000 Zeichen kommen heil an', () => TS.net.big === 180000);
  // Lange genug laufen lassen, um Datenmenge und Gleichlauf zu messen
  await Promise.all(all.map((p) => p.do(leaveStation)));
  await host.do(() => { const r = TS.net.party.room, send = r.sendText; TS.net.sum = [0, 0]; r.sendText = (id, s) => { TS.net.sum[0]++; TS.net.sum[1] += s.length; return send.call(r, id, s); }; });
  await Promise.all(guests.map((p) => p.page.keyboard.down('KeyW')));
  await sleep(6000);
  const [n, bytes] = await host.do(() => TS.net.sum);
  await Promise.all(guests.map((p) => p.page.keyboard.up('KeyW')));
  t.check(n / 18 > 6 && n / 18 < 24 && bytes / 18 < 15000, `Gastgeber sendet je Mitspieler ${(n / 18).toFixed(1)} Meldungen und ${(bytes / 18 / 1024).toFixed(1)} kB je Sekunde`);
  // Einer geht: ein neuer übernimmt den Platz des Autopiloten
  await guests[2].close();
  await host.until('Autopilot für Dora', () => !!TS.sim.byId(3)?.bot, null, 20000);
  await five.page.fill('#room-code', code);
  await five.page.click('#join-room');
  await five.until('übernimmt den freien Platz', () => TS.game.playing && TS.sim.me.id === 3 && TS.sim.players.length === 4, null, 20000);
  await guests[0].until('sieht Emil statt Dora', () => TS.sim.byId(3).name === 'Emil' && !TS.sim.byId(3).bot);
  // Der Gastgeber beendet die Partie, der Raum bleibt
  await host.do(() => { TS.net.askQuit(); document.querySelector('#dgB button').click(); });
  for (const p of [guests[0], guests[1], five]) await p.until('zurück in der Lobby', () => !TS.game.playing && TS.net.party.players.length === 4 && !document.getElementById('lobby').hidden);
  await launch([host, guests[0], guests[1], five]);
  // Falscher Code und fremde Version
  await six.page.fill('#room-code', code === 'ZZZZ' ? 'YYYY' : 'ZZZZ');
  await six.page.click('#join-room');
  await six.until('falscher Code: verständlicher Hinweis', () => /Raum nicht gefunden/.test(document.getElementById('room-error')?.textContent || ''), null, 20000);
  await Promise.all([host, guests[0], guests[1], five, six].map((p) => p.close()));
}

/** Der eigene Spielstand als Ausgangspunkt: alle sehen die Station, die Datei im Browser bleibt unberührt. */
async function own(t, browser) {
  const host = await Person.open(t, browser, 'Anna', 'ws');
  await host.page.click('#sGo');
  await host.until('spielt allein', () => TS.game.playing && !TS.sim.shared());
  await host.do(() => { Object.assign(TS.g.store, { erz: 50, quarz: 50, kalk: 50, faser: 50, kupfer: 50 }); TS.g.lex.funke = 1; TS.g.day = 3; TS.g.bag.traube = 2; TS.game.ask('build', { t: 'gang', b: 0, i: 1, j: 0 }); TS.game.ask('build', { t: 'gewaechs', b: 0, i: 2, j: 0 }); TS.game.save(true); });
  await host.page.reload();
  await host.page.waitForFunction(() => window.TS?.net);
  const file = await host.do(() => localStorage.getItem('tiefsee-station.v1'));
  t.check(!!file && file.length > 100, 'Allein wird gespeichert');
  await host.page.click('#sCrew');
  await host.page.click('#create-room');
  await host.page.click('#room-start [data-k=eigen]');
  const ben = await Person.open(t, browser, 'Ben', 'http', `?room=${await host.do(() => TS.net.code)}`);
  await host.until('Ben ist da', () => TS.net.party.players.length === 2);
  await launch([host, ben]);
  await ben.until('sieht Station, Lager, Tag und Lexikon des Gastgebers', () => TS.station.mods.length === 3 && TS.g.day === 3 && TS.g.lex.funke === 1 && TS.g.store.erz > 30);
  t.check(await ben.do(() => !TS.g.bag.traube) && await host.do(() => TS.g.bag.traube === 2), 'Die Tasche des Gastgebers bleibt seine');
  await ben.do(() => TS.game.ask('remove', { m: [0, 2, 0] }));
  await host.until('Ben hat umgebaut', () => TS.station.mods.length === 2);
  await host.do(() => { TS.net.askQuit(); document.querySelector('#dgB button').click(); });
  t.check(await host.do(() => localStorage.getItem('tiefsee-station.v1')) === file, 'Der eigene Spielstand ist unverändert');
  await host.page.click('#leave-room');
  await host.page.click('#lobby-back');
  await host.page.click('#sGo');
  await host.until('spielt allein weiter, mit allen Modulen', () => TS.game.playing && !TS.sim.shared() && TS.station.mods.length === 3 && TS.g.bag.traube === 2);
  await Promise.all([host, ben].map((p) => p.close()));
}

/** Bootsdock, gemeinsame Fahrt, Lecks und Stromausfall, Weggang am Steuer. */
async function boat(t, browser) {
  const { host, guests, all, code } = await setup(t, browser, ['ws', 'ws', 'http']);
  const [ben, cem] = guests;
  await launch(all);
  // Station mit Dock, Zufall aus
  await host.do(() => { TS.alarm.enabled = false; for (const k in TS.ITEMS) TS.g.store[k] = 90; TS.g.lex.wrack = 1; for (const [m, i, j] of [['gang', 1, 0], ['kraft', 2, 0], ['gang', 0, 1], ['dock', 0, 2]]) TS.sim.emit('add', m, 0, i, j, 0, 0); });
  await Promise.all(guests.map((p) => p.until('sieht das Dock', () => TS.station.mods.some((m) => m.t === 'dock'))));
  const toDock = async (dx) => {
    const { set, P } = TS.game.dbg, p = TS.station.pos(TS.station.mods.find((m) => m.t === 'dock')), z0 = P.z;
    for (let i = 1; i <= 3; i++) { set({ pos: [p[0] + dx * i / 3, p[1] + 1.62, z0 + (p[2] + 1.4 - z0) * i / 3] }); await new Promise((r) => { setTimeout(r, 200); }); }
  };
  for (const [i, p] of all.entries()) await p.do(toDock, [0, 1.2, -1.2][i]);
  await ben.do(() => TS.game.ask('boat', { k: 'boot' }));
  await Promise.all(all.map((p) => p.until('sieht das neue Boot am Dock', () => TS.g.sub?.dock === 0)));
  await cem.do(() => TS.game.ask('boat', { k: 'arm' }));
  await ben.do(() => TS.game.ask('boat', { k: 'sonar' }));
  await Promise.all(all.map((p) => p.until('Greifarm und Sonar eingebaut', () => TS.g.sub.eq.arm === 1 && TS.g.sub.eq.sonar === 1)));
  // Ben steuert, Cem und Anna fahren mit
  for (const [i, p] of [ben, cem, host].entries()) {
    await p.do(() => TS.game.ask('board'));
    await p.until(`sitzt auf Platz ${i + 1}`, (n) => TS.g.ride === n, i + 1);
  }
  await Promise.all(all.map((p) => p.until('sieht alle drei an Bord', () => TS.sim.players.every((q) => q.s.ride > 0))));
  await ben.do(() => TS.game.ask('undock'));
  await cem.until('Boot hat abgelegt', () => TS.g.sub.dock === -1);
  const from = await host.do(() => [TS.g.sub.x, TS.g.sub.z]);
  await ben.do(() => TS.game.dbg.set({ yaw: Math.PI / 2, pitch: 0 }));
  await ben.page.keyboard.down('KeyW');
  await sleep(5000);
  await ben.page.keyboard.up('KeyW');
  await sleep(5000); // ausrollen lassen
  const at = await Promise.all(all.map((p) => p.do(() => [TS.g.sub.x, TS.g.sub.y, TS.g.sub.z, TS.game.dbg.P.x, TS.game.dbg.P.z])));
  t.check(Math.hypot(at[0][0] - from[0], at[0][2] - from[1]) > 8, `Das Boot ist ${Math.hypot(at[0][0] - from[0], at[0][2] - from[1]).toFixed(0)} m gefahren`);
  t.check(at.every((a) => Math.hypot(a[0] - at[1][0], a[1] - at[1][1], a[2] - at[1][2]) < 0.6), 'Das Boot steht überall am selben Ort');
  t.check(at.every((a) => Math.hypot(a[0] - a[3], a[2] - a[4]) < 3.2), 'Mitfahrende bleiben im Boot');
  // Greifarm und Sonar
  const ore = await ben.do(() => { const u = TS.g.sub; return TS.world.nodes.filter((o) => TS.g.taken[o.id] === undefined).sort((a, b) => Math.hypot(a.x - u.x, a.z - u.z) - Math.hypot(b.x - u.x, b.z - u.z))[0]; });
  await ben.do(async (o) => { const { set, P } = TS.game.dbg; for (let i = 0; i < 40 && Math.hypot(o.x - P.x, o.z - P.z) > 5; i++) { const l = Math.hypot(o.x - P.x, o.z - P.z); set({ pos: [P.x + (o.x - P.x) / l * 3, Math.max(P.y, o.y + 4), P.z + (o.z - P.z) / l * 3] }); await new Promise((r) => { setTimeout(r, 180); }); } await new Promise((r) => { setTimeout(r, 300); }); TS.game.ask('node', { i: o.id }); }, ore);
  await cem.until('Greifarm hat gesammelt', (i) => TS.g.taken[i] !== undefined, ore.id);
  await cem.do((i) => TS.game.ask('node', { i }), ore.id + 1);
  const en = await host.do(() => TS.g.sub.en);
  await ben.do(() => TS.game.ask('pulse'));
  await host.until('Sonar kostet Fahrakku', (e) => TS.g.sub.en < e - 2, en);
  // Aussteigen und wieder einsteigen
  await cem.do(() => TS.game.ask('off'));
  await cem.until('ist ausgestiegen und schwimmt neben dem Boot', () => !TS.g.ride && !TS.g.inside && TS.sub.near(TS.game.dbg.P) < 7);
  await ben.until('sieht Cem draußen', () => !TS.sim.byId(2).s.ride);
  await cem.do(() => TS.game.ask('board'));
  await cem.until('ist wieder an Bord', () => TS.g.ride === 2);
  // Wer steuert, geht: das Boot bleibt, jemand anderes übernimmt
  await ben.close();
  await host.until('Autopilot für Ben, Steuer frei', () => !!TS.sim.byId(1)?.bot && !TS.sub.pilot(), null, 20000);
  await cem.until('Steuer ist frei', () => !TS.sub.pilot());
  await cem.do(() => TS.game.ask('helm'));
  await cem.until('übernimmt das Steuer', () => TS.g.ride === 1);
  // Ben kommt zurück und sieht das Boot
  const ben2 = await Person.open(t, browser, 'Ben', 'ws', `?room=${code}`);
  await ben2.until('ist zurück und kennt das Boot', () => TS.game.playing && TS.g.sub && TS.g.sub.dock === -1 && TS.sub.pilot()?.id === 2, null, 20000);
  await cem.do(async () => { const { set, P } = TS.game.dbg, b = TS.sub.berth(TS.sub.dockMod()); for (let i = 0; i < 60; i++) { const d = [b[0] - P.x, b[1] + 1 - P.y, b[2] - P.z], l = Math.hypot(...d); if (l < 5) break; set({ pos: P.toArray().map((v, k) => v + d[k] / l * 3) }); await new Promise((r) => { setTimeout(r, 180); }); } await new Promise((r) => { setTimeout(r, 400); }); TS.game.ask('dock'); });
  await Promise.all([host, cem].map((p) => p.until('nach dem Andocken im Dock', () => TS.g.inside && !TS.g.ride && TS.g.sub.dock === 0)));
  // Leck und Stromausfall
  await host.do(() => TS.alarm.start(0, 'leck'));
  await Promise.all([cem, ben2].map((p) => p.until('sieht das Leck, das Wasser steigt', () => TS.g.em.leaks.length > 0 && TS.alarm.wet(0) > 0.01)));
  const fix = async (what) => {
    for (let k = 0; k < 90 && TS.g.em[what].length; k++) {
      const l = TS.g.em[what][0], s = TS.alarm.spot(l), { P, set } = TS.game.dbg, d = [s[0] + Math.sin(s[3]) * 1.7 - P.x, s[2] + Math.cos(s[3]) * 1.7 - P.z], r = Math.hypot(...d);
      if (r > 1.5) set({ pos: [P.x + d[0] * Math.min(1, 5 / r), P.y, P.z + d[1] * Math.min(1, 5 / r)] }); else TS.game.ask(what === 'leaks' ? 'mend' : 'fuse', { n: l.n });
      await new Promise((q) => { setTimeout(q, 280); });
    }
  };
  await Promise.all([cem.do(fix, 'leaks'), ben2.do(fix, 'leaks')]);
  await Promise.all([host, cem, ben2].map((p) => p.until('Leck ist dicht', () => TS.g.em.leaks.length === 0)));
  await host.do(() => TS.alarm.start(0, 'strom'));
  await cem.until('Stromausfall: die Station ist dunkel', () => TS.g.em.fuses.length === 3 && TS.station.bases[0].on === false);
  await cem.do(fix, 'fuses');
  await Promise.all([host, cem, ben2].map((p) => p.until('Strom ist wieder da', () => TS.g.em.fuses.length === 0 && TS.station.bases[0].on)));
  t.check(await cem.do(() => TS.profile.n.sicherung === 3 && !localStorage.getItem('tiefsee-station.v1')), 'Zähler für Erfolge laufen mit, gespeichert wird die Partie nicht');
  await Promise.all([host, cem, ben2].map((p) => p.close()));
}

const RUNS = {
  ws: (t, b) => full(t, b, ['ws', 'ws', 'ws']),
  http: (t, b) => full(t, b, ['http', 'http', 'http']),
  gemischt: (t, b) => full(t, b, ['http', 'ws', 'http', 'ws']),
  voll: crowd,
  eigen: own,
  boot: boat,
};

const worker = await startWorker();
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
try {
  for (const name of Object.keys(RUNS).filter((k) => !wanted.length || wanted.includes(k))) {
    const t = new Run(name);
    const t0 = Date.now();
    try {
      await RUNS[name](t, browser);
    } catch (err) {
      t.check(false, `Abbruch: ${err.stack.slice(0, 600)}`);
    }
    for (const c of browser.contexts()) await c.close();
    console.log(`${name} (${((Date.now() - t0) / 1000).toFixed(0)} s)\n${t.lines.join('\n')}`);
  }
} finally {
  await browser.close();
  try { process.kill(-worker.pid); } catch { /* schon beendet */ }
}
console.log(bad ? `${bad} von ${good + bad} Prüfungen fehlgeschlagen.` : `Alle ${good} Prüfungen bestanden.`);
process.exit(bad ? 1 : 0);
