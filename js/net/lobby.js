// Lobby auf dem Titelbild: Name und Farbe, Raum erstellen oder beitreten, Einladungslink, Taucherliste, Start.
import { cleanCode } from './room.js';

const { game: G, divers: D } = TS;
const $ = (id) => document.getElementById(id);

function el(tag, props = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e[k] = v;
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false && v !== null && v !== undefined) e.setAttribute(k, v);
  }
  e.append(...children.flat().filter(Boolean));
  return e;
}

export class Lobby {
  constructor(party) {
    this.party = party;
    this.root = $('lobby');
    this.open = false;
    this.key = '';
    const name = this.name = el('input', { id: 'my-name', type: 'text', maxlength: '16', autocomplete: 'off', spellcheck: 'false', placeholder: 'Dein Name', value: party.me.name });
    name.oninput = () => party.updateMe({ name: name.value });
    name.onkeydown = (e) => { if (e.key === 'Enter') name.blur(); };
    this.colors = el('div', { class: 'colors', role: 'group', 'aria-label': 'Anzugfarbe' }, D.COLORS.map(([hex, label]) => el('button', { type: 'button', style: `--c:${hex}`, 'data-c': hex, title: label, 'aria-label': label, onclick: () => { party.updateMe({ color: hex }); this._mark(); } })));
    this.part = el('div', { class: 'part' });
    this.root.append(el('h2', { text: 'Mit Freunden tauchen' }), el('div', { class: 'me' }, el('label', { for: 'my-name', text: 'Name' }), name, el('span', { text: 'Anzug' }), this.colors), this.part);
    $('sCrew').onclick = () => { TS.audio.start(); this.show(true); };
    this._mark();
    party.on('change', () => this.render());
    this.render();
  }

  _mark() {
    for (const b of this.colors.children) b.classList.toggle('on', b.dataset.c === this.party.me.color);
  }

  show(on) {
    this.open = on;
    this.root.hidden = !on;
    document.body.classList.toggle('crew', on);
    this.render();
  }

  render() {
    const { party: p } = this;
    if ((p.active || p.busy || p.error) && !this.open && !G.playing) { this.show(true); return; }
    if (!G.playing) D.crew(p.active ? p.players : []);
    // Nur neu aufbauen, wenn sich etwas geändert hat, damit Eingaben nicht verloren gehen
    const key = JSON.stringify([p.role, p.busy, p.code, p.error, p.players, p.options, p.running, this.open, !!G.mySave()]);
    if (key === this.key) return;
    this.key = key;
    this.part.replaceChildren(...(p.active ? this._room() : this._invite()).filter(Boolean));
  }

  _invite() {
    const { party: p } = this;
    if (p.busy) {
      return [el('p', { class: 'state', text: p.busy === 'host' ? 'Raum wird geöffnet' : 'Verbindung zum Gastgeber wird aufgebaut' }),
        el('div', { class: 'row' }, el('button', { type: 'button', class: 'btn', id: 'cancel-room', text: 'Abbrechen', onclick: () => { p.leave(); p.emit('change'); } }))];
    }
    const code = el('input', { id: 'room-code', type: 'text', maxlength: '4', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', placeholder: 'Code', 'aria-label': 'Raumcode', value: p.lastCode });
    const go = () => { if (cleanCode(code.value).length === 4) p.join(cleanCode(code.value)); else code.focus(); };
    code.oninput = () => { code.value = cleanCode(code.value); };
    code.onkeydown = (e) => { if (e.key === 'Enter') { code.blur(); go(); } };
    return [p.error ? el('p', { class: 'alert', role: 'alert', id: 'room-error', text: p.error }) : el('p', { text: 'Bis zu vier Taucher bauen eine Station. Öffne einen Raum und schick den Link weiter, oder gib den Code deiner Freunde ein.' }),
      el('div', { class: 'row' }, el('button', { type: 'button', class: 'btn pri', id: 'create-room', text: 'Raum erstellen', onclick: () => p.host() }),
        el('span', { class: 'join' }, code, el('button', { type: 'button', class: 'btn', id: 'join-room', text: 'Beitreten', onclick: go }))),
      el('div', { class: 'row' }, el('button', { type: 'button', class: 'btn quiet', id: 'lobby-back', text: 'Zurück', onclick: () => { p.error = ''; this.show(false); } }))];
  }

  _room() {
    const { party: p } = this, host = p.role === 'host';
    const list = el('ul', { class: 'divers' }, p.players.map((q) => el('li', { style: `--c:${q.color}` }, el('b', { text: q.name }), el('span', { text: [q.id === 0 && 'Gastgeber', q.id === p.id && 'du'].filter(Boolean).join(', ') }))));
    const link = el('input', { id: 'room-link', type: 'text', readonly: true, 'aria-label': 'Einladungslink', value: p.link, onfocus: () => link.select() });
    const own = host && G.mySave();
    const start = own && !p.running && el('div', { class: 'seg', id: 'room-start' }, [['neu', 'Neue Station'], ['eigen', `Meine Station, Tag ${own.day + 1}`]].map(([k, t]) => el('button', { type: 'button', class: p.options.start === k ? 'on' : '', 'data-k': k, text: t, onclick: () => p.setOption('start', k) })));
    return [
      el('p', { class: 'code' }, 'Raumcode ', el('b', { id: 'room-code-text', text: p.code })),
      el('div', { class: 'row' }, link, el('button', { type: 'button', class: 'btn', id: 'share-link', text: 'Link teilen', onclick: () => shareLink(p) })),
      list, start,
      host && start ? el('p', { class: 'hint', text: 'Dein eigener Spielstand bleibt, wie er ist. Gemeinsame Partien werden nicht gespeichert.' }) : el('p', { class: 'hint', text: host ? 'Gemeinsame Partien werden nicht gespeichert.' : p.running ? 'Die Partie läuft.' : 'Der Gastgeber startet, dann geht es für alle los.' }),
      el('div', { class: 'row' },
        host && el('button', { type: 'button', class: 'btn pri', id: 'launch', text: p.players.length > 1 ? 'Gemeinsam abtauchen' : 'Abtauchen', onclick: () => { TS.audio.start(); p.launch(); } }),
        !host && p.running && el('button', { type: 'button', class: 'btn pri', id: 'enter', text: 'Einsteigen', onclick: () => { TS.audio.start(); p.enter(); } }),
        el('button', { type: 'button', class: 'btn', id: 'leave-room', text: host ? 'Raum schließen' : 'Raum verlassen', onclick: () => { p.leave(); p.emit('change'); } })),
    ];
  }
}

/** Teilen-Dialog des Geräts, sonst Zwischenablage, sonst zum Abschreiben anzeigen. */
export async function shareLink(party) {
  const { ui: UI } = TS;
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ title: 'Tiefsee-Station', text: 'Tauch mit mir in der Tiefsee-Station', url: party.link });
      return;
    } catch (err) {
      if (err.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(party.link);
    UI.toast('Link kopiert', null, 1);
  } catch {
    const field = $('room-link');
    if (field && !G.playing) field.select();
    else UI.dialog('Einladungslink', party.link, [['Schließen']]);
  }
}
