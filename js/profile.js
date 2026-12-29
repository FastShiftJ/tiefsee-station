// profile.js – Erfolge, Tagesaufgabe und freigeschaltete Bootsfarben. Gehört zur Person und bleibt in diesem Browser,
// unabhängig vom Spielstand. Eine gemeinsame Partie selbst wird weiterhin nicht gespeichert
'use strict';
{
  const KEY = 'tiefsee-station.erfolge', PR = TS.profile = { n: {}, ach: {}, day: null, streak: 0, last: '' }, S = TS.station;
  const lex = g => Object.keys(g.lex).length, full = g => g.sub && g.sub.eq.hull > 1 && ['motor', 'akku', 'arm', 'sonar'].every(k => g.sub.eq[k]);
  // [Kennung, Name, Bedingung, Bild, Fortschritt(Zähler, Spielstand) -> [Stand, Ziel]]
  PR.LIST = [
    ['strandgut', 'Strandgut', '50 Rohstoffe gesammelt', 'item:erz', n => [n.sammeln, 50]], ['hamster', 'Volle Netze', '500 Rohstoffe gesammelt', 'eq:netz', n => [n.sammeln, 500]],
    ['neugier', 'Neugierig', '10 Einträge im Lexikon', 'lex:falter', (n, g) => [lex(g), 10]], ['forscher', 'Meeresforscher', '25 Einträge im Lexikon', 'lex:schild', (n, g) => [lex(g), 25]], ['lexikon', 'Lückenlos', 'Das ganze Lexikon gefüllt', 'lex:riese', (n, g) => [lex(g), Object.keys(TS.LEX).length]],
    ['ausbau', 'Ausbau', 'Station mit 5 Modulen', 'mod:gang', () => [S.mods.length, 5]], ['stadt', 'Stadt unter Wasser', 'Station mit 15 Modulen', 'mod:kuppel', () => [S.mods.length, 15]],
    ['gaertner', 'Grüner Daumen', '5 Ernten im Gewächshaus', 'mod:gewaechs', n => [n.ernte, 5]], ['fischer', 'Schnelle Hände', '20 Funkenbarben gegriffen', 'lex:funke', n => [n.fisch, 20]],
    ['tief', 'Druckausgleich', '100 m tief getaucht', 'eq:anzug3', (n, g) => [Math.round(g.maxD), 100]], ['tiefer', 'Ganz unten', '240 m tief getaucht', 'eq:anzug5', (n, g) => [Math.round(g.maxD), 240]],
    ['kapitaen', 'Leinen los', 'Die „Orka“ gebaut', 'boat:boot', (n, g) => [g.sub ? 1 : 0, 1]], ['fahrt', 'Langstrecke', '5 Kilometer im U-Boot', 'eq:scooter', n => [Math.floor(n.fahrt || 0), 5000]], ['werft', 'Voll ausgestattet', 'Jedes Bauteil der „Orka“ eingebaut', 'boat:rumpf3', (n, g) => [full(g) ? 1 : 0, 1]],
    ['klempner', 'Dicht!', '5 Lecks abgedichtet', 'item:harz', n => [n.leck, 5]], ['licht', 'Es werde Licht', '9 Sicherungen eingesetzt', 'eq:akku', n => [n.sicherung, 9]],
    ['grotte', 'Unter dem Boden', 'Die Kristallgrotten betreten', 'lex:kristall', (n, g) => [g.seen[3] ? 1 : 0, 1]], ['begegnung', 'Er hat dich gesehen', 'Den Grabenwanderer gescannt', 'lex:kalmar', (n, g) => [g.lex.riese ? 1 : 0, 1]], ['waechter', 'An ihm vorbei', 'Den Grottenwächter gescannt', 'lex:waechter', (n, g) => [g.lex.waechter ? 1 : 0, 1]],
    ['woche', 'Zuhause', '5 Tage unter Wasser', 'mod:kapsel', (n, g) => [g.day, 5]], ['crew', 'Mannschaft', 'Mit anderen getaucht', 'eq:flasche4', () => [TS.sim.shared() && TS.sim.humans().length > 1 ? 1 : 0, 1]], ['treu', 'Dranbleiben', '5 Tagesaufgaben geschafft', 'eq:suppe', n => [n.tag, 5]]
  ];
  // Tagesaufgaben: [Kennung, Text, Zähler, Menge, passt zum Spielstand]
  const DAILY = [
    ['Sammle 25 Rohstoffe', 'sammeln', 25], ['Greif 6 Funkenbarben', 'fisch', 6], ['Scanne 3 neue Einträge fürs Lexikon', 'scannen', 3, g => lex(g) < 28], ['Ernte zweimal Tiefenkohl', 'ernte', 2, () => S.mods.some(m => m.t === 'gewaechs')], ['Baue 3 Module', 'modul', 3], ['Schwimm 900 Meter', 'weg', 900],
    ['Fahr 1200 Meter mit der „Orka“', 'fahrt', 1200, g => !!g.sub], ['Stell 4 Dinge am Werkpult her', 'bauen', 4], ['Sammle 8 Kupfererz', 'kupfer', 8, g => g.eq.suit > 0], ['Sammle 6 Tangharz', 'harz', 6, g => g.eq.suit > 0], ['Sammle 5 Lumenit', 'lumen', 5, g => g.eq.suit > 1], ['Sammle 4 Titanknollen', 'titan', 4, g => g.eq.suit > 3 || g.sub && g.sub.eq.hull > 1 && g.sub.eq.arm], ['Sammle 12 Tangfasern', 'faser', 12]
  ];
  PR.GIFTS = [{ erz: 5, quarz: 4, kupfer: 2 }, { harz: 3, schrott: 3, gel: 2 }, { lumen: 3, obsidian: 2, suppe: 2 }, { titan: 2, opal: 1, suppe: 2 }];
  const date = (off = 0) => { const d = new Date(Date.now() + off * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const num = (v, m = 1e9) => Number.isFinite(+v) ? Math.min(Math.max(+v, 0), m) : 0;
  // Zählerstände aus Speicher oder Konto übernehmen; der höhere gilt
  PR.merge = o => { if (!o || typeof o !== 'object') return; for (const k in o.n || {}) if (/^[a-z]{2,12}$/.test(k)) PR.n[k] = Math.max(PR.n[k] || 0, num(o.n[k])); for (const [id] of PR.LIST) if (o.ach && o.ach[id]) PR.ach[id] = 1; const d = o.day; if (d && DAILY[d.i] && /^\d{4}-\d\d-\d\d$/.test(d.d) && (!PR.day || d.d > PR.day.d || d.d === PR.day.d && num(d.n) > PR.day.n)) PR.day = { d: d.d, i: d.i | 0, n: num(d.n), done: d.done ? 1 : 0 }; if (typeof o.last === 'string' && o.last > PR.last) { PR.last = o.last.slice(0, 10); PR.streak = num(o.streak, 9999) | 0; } };
  PR.pack = () => ({ n: PR.n, ach: PR.ach, day: PR.day, streak: PR.streak, last: PR.last });
  let dirty = false; PR.save = () => { if (!dirty) return; dirty = false; try { localStorage.setItem(KEY, JSON.stringify(PR.pack())); } catch (e) { /* ohne Speicher gelten sie bis zum Neuladen */ } };
  try { PR.merge(JSON.parse(localStorage.getItem(KEY))); } catch (e) { /* neu beginnen */ }

  PR.count = () => PR.LIST.filter(a => PR.ach[a[0]]).length; PR.paints = () => TS.PAINT.map((p, i) => i).filter(i => PR.count() >= TS.PAINT[i][2]);
  PR.view = () => TS.g && TS.sim.me ? TS.g : null;
  PR.progress = a => { const g = PR.view(); if (PR.ach[a[0]]) return 1; const [v, m] = a[4](PR.n, g); return Math.min(.99, (v || 0) / m); };
  // Die Aufgabe des Tages ist für alle dieselbe, soweit sie zum Stand der Partie passt
  PR.today = g => { const d = date(); if (PR.day && PR.day.d === d) return PR.day; if (!g) return null; let h = 7; for (const c of d) h = (h * 33 + c.charCodeAt(0)) % 99991; let i = h % DAILY.length; while (DAILY[i][3] && !DAILY[i][3](g)) i = (i + 1) % DAILY.length; PR.day = { d, i, n: 0, done: 0 }; dirty = true; return PR.day; };
  PR.task = () => { const d = PR.day; if (!d || d.d !== date()) return null; const [t, , m] = DAILY[d.i]; return { t, n: Math.min(Math.floor(d.n), m), m, done: !!d.done, streak: PR.last >= date(-1) ? PR.streak : 0 }; };
  PR.add = (k, v = 1) => {
    PR.n[k] = (PR.n[k] || 0) + v; dirty = true; const d = PR.today(TS.g); if (!d || d.done || DAILY[d.i][1] !== k) return; d.n += v; if (d.n < DAILY[d.i][2]) return;
    d.done = 1; PR.n.tag = (PR.n.tag || 0) + 1; PR.streak = PR.last === date(-1) ? PR.streak + 1 : 1; PR.last = d.d; TS.game.ask('gift', { k: Math.min(3, Math.max(0, TS.g.eq.suit - (TS.g.eq.suit > 3 ? 1 : 0))) }); PR.onDay && PR.onDay(DAILY[d.i][0], PR.streak); PR.save();
  };
  PR.check = () => { const g = PR.view(); if (!g) return; PR.today(g); for (const a of PR.LIST) { if (PR.ach[a[0]]) continue; const [v, m] = a[4](PR.n, g); if ((v || 0) >= m) { const before = PR.paints().length; PR.ach[a[0]] = 1; dirty = true; PR.onAch && PR.onAch(a, PR.paints().length > before ? TS.PAINT[PR.paints().length - 1][0] : ''); PR.save(); return; } } };
}
