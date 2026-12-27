// Einstieg des Mehrspielers: verbindet Gruppe, Lobby und Spiel und kümmert sich um Einladungslink und Verlassen.
import { Lobby, shareLink } from './lobby.js';
import { Party } from './party.js';
import { cleanCode } from './room.js';

const { game: G, ui: UI } = TS;

function begin() {
  const party = new Party(), lobby = new Lobby(party);

  /** Mitspieler behalten den Code in der Adresse, damit Neuladen wieder in den Raum führt. */
  const address = () => {
    const { role, code } = party;
    try {
      history.replaceState(null, '', role === 'client' ? `?room=${code}` : location.pathname);
    } catch {
      // Eingebettete Rahmen verbieten das teilweise; das Spiel braucht es nicht
    }
  };
  const back = () => { G.end(); lobby.show(true); };

  party.on('change', () => { if (party.role === 'client' && !location.search.includes(party.code)) address(); });
  party.on('start', () => {
    lobby.show(false);
    if (matchMedia('(pointer: coarse)').matches) UI.setTouch(true);
    // Mausfang und Ton erlaubt der Browser nur nach einer Eingabe
    if (navigator.userActivation?.isActive) G.dive();
    else UI.dialog('Es geht los', 'Die anderen sind schon in der Kapsel.', [['Abtauchen', () => G.dive(), 1]]);
    if (party.role === 'host') setTimeout(() => UI.radio('„Alle an Bord. Lager, Lexikon und Ziele teilt ihr euch, Flasche und Tasche hat jeder selbst.“', 9), 900);
  });
  party.on('stop', () => { back(); UI.toast('Der Gastgeber hat die Partie beendet', null, 1); });
  party.on('notice', ({ text }) => UI.toast(text));
  party.on('lost', ({ text, playing, host }) => {
    address();
    // Der Gastgeber behält seine Partie, für alle anderen ist sie zu Ende
    if (playing && host) { party.error = ''; UI.toast(text); return; }
    if (playing) back(); else lobby.render();
  });

  TS.net = {
    party,
    get code() { return party.code; },
    shareLink: () => shareLink(party),
    askQuit() {
      const host = TS.sim.role === 'host';
      UI.dialog(host ? 'Partie für alle beenden?' : 'Partie verlassen?', host ? 'Die gemeinsame Station geht dabei verloren.' : 'Der Autopilot übernimmt deinen Taucher. Solange der Raum offen ist, kannst du wieder einsteigen.',
        [[host ? 'Beenden' : 'Verlassen', () => { party.quit(); back(); }, 1], ['Weiterspielen']]);
    },
    /** Ein Tab im Hintergrund rechnet nicht weiter: sauber verlassen, statt alle warten zu lassen. */
    abandon() {
      const host = TS.sim.role === 'host';
      party.leave();
      party.error = host ? 'Du hast den Tab gewechselt. Damit ist der Raum geschlossen und die Partie beendet.' : 'Du hast den Tab gewechselt und damit den Raum verlassen. Mit „Beitreten“ kommst du zurück.';
      address();
      back();
    },
  };

  setInterval(() => party.watch(), 1000);
  addEventListener('pagehide', () => party.leave());
  // Zurück aus dem Zwischenspeicher des Browsers: Die Verbindung ist dann bereits beendet
  addEventListener('pageshow', (e) => { if (e.persisted && !G.playing) lobby.render(); });

  // Einladungslink: gleich verbinden
  const code = cleanCode(new URLSearchParams(location.search).get('room'));
  if (code.length === 4) party.join(code);
}

if (G.ready) begin();
else addEventListener('tiefsee-bereit', begin, { once: true });
