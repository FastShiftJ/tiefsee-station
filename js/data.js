// data.js – Rohstoffe, Rezepte, Lexikon und Ziele
'use strict';
{
  TS.ITEMS = {
    erz: ['Eisenknolle', 'Liegt auf dem Riffsand und im Tangwald.'], quarz: ['Quarz', 'Klare Kristalle für Glas und Sensoren.'], kalk: ['Korallenkalk', 'Abgestorbene Korallenäste. Nur im Riff.'],
    faser: ['Tangfaser', 'Zäh und biegsam. Riff und Tangwald.'], kupfer: ['Kupfererz', 'Am Riffrand und im Tangwald.'], harz: ['Tangharz', 'Dichtet alles. Tropft nur im Tangwald.'],
    schrott: ['Wrackteil', 'Rostfreier Stahl aus Wracks.'], lumen: ['Lumenit', 'Leuchtet von selbst. Hänge des Grabens.'], obsidian: ['Grabenglas', 'Hart wie nichts sonst. Ab 90 m.'], schwefel: ['Schwefelkristall', 'Rund um die heißen Schlote.'], titan: ['Titanknolle', 'Nur in den Kristallgrotten.'], opal: ['Tiefenopal', 'Schillert in den Kristallgrotten.'],
    traube: ['Seetraube', 'Knackig und salzig.', 14], fisch: ['Funkenbarbe', 'Roh nicht jedermanns Sache.', 12], kohl: ['Tiefenkohl', 'Aus dem eigenen Gewächshaus.', 32], suppe: ['Riffeintopf', 'Heiß, kräftig, macht lange satt.', 60], gel: ['Wundgel', 'Heilt 45 Punkte.', 0, 45]
  };
  // [id, Name, Beschreibung, Kosten, {Ort, Voraussetzung, Wirkung}]
  TS.RECIPES = [
    { id: 'flasche2', n: 'Doppelflasche', d: 'Luft für 120 statt 60 Sekunden.', c: { erz: 3, quarz: 1 }, set: ['tank', 1] },
    { id: 'flossen', n: 'Flossen', d: 'Du schwimmst um ein Drittel schneller.', c: { faser: 4, kalk: 1 }, set: ['fins', 1] },
    { id: 'netz', n: 'Tragenetz', d: 'Platz für 60 statt 30 Teile.', c: { faser: 5, erz: 2 }, set: ['net', 1] },
    { id: 'akku', n: 'Großer Akku', d: 'Doppelte Energie für Lampe und Scanner.', c: { kupfer: 2, quarz: 2 }, set: ['akku', 1] },
    { id: 'anzug2', n: 'Tanganzug', d: 'Druckfest bis 60 m. Damit kommst du in den Tangwald.', c: { faser: 6, erz: 3, kalk: 3 }, set: ['suit', 1] },
    { id: 'impuls', n: 'Schreckimpuls', d: 'Vertreibt Angreifer. Kostet 15 Energie.', c: { quarz: 3, kupfer: 2 }, set: ['pulse', 1] },
    { id: 'suppe', n: 'Riffeintopf', d: 'Aus zwei Funkenbarben wird eine Mahlzeit.', c: { fisch: 2, faser: 1 }, give: 'suppe' },
    { id: 'gel', n: 'Wundgel', d: 'Heilt 45 Punkte.', c: { faser: 2, kalk: 1 }, give: 'gel' },
    { id: 'flasche3', n: 'Kreislaufgerät', d: 'Luft für 220 Sekunden.', c: { erz: 5, kupfer: 3, harz: 2 }, set: ['tank', 2], lab: 1 },
    { id: 'scooter', n: 'Tauchscooter', d: 'Schnell schwimmen zieht dich doppelt so weit. Braucht Energie.', c: { kupfer: 4, schrott: 3, harz: 2 }, set: ['scoot', 1], lab: 1 },
    { id: 'anzug3', n: 'Panzeranzug', d: 'Druckfest bis 125 m, für die Hänge des Grabens.', c: { schrott: 5, harz: 4, quarz: 4 }, set: ['suit', 2], lab: 1, need: 'wrack' },
    { id: 'lampe2', n: 'Lumenitlampe', d: 'Leuchtet doppelt so hell und weit.', c: { lumen: 3, quarz: 2 }, set: ['lamp', 1], lab: 1 },
    { id: 'flasche4', n: 'Tiefenlunge', d: 'Luft für 340 Sekunden.', c: { obsidian: 3, schwefel: 2, harz: 2 }, set: ['tank', 3], lab: 1 },
    { id: 'anzug4', n: 'Abyss-Anzug', d: 'Druckfest bis 200 m. Der ganze Graben steht dir offen.', c: { obsidian: 5, lumen: 4, schwefel: 2 }, set: ['suit', 3], lab: 1, need: 'vorposten' },
    { id: 'anzug5', n: 'Grottenanzug', d: 'Druckfest bis 260 m. Damit steigst du auch in den Kristallgrotten aus.', c: { titan: 6, opal: 3, obsidian: 2 }, set: ['suit', 4], lab: 1, need: 'meridian' }
  ];
  // U-Boot „Orka“: Bau und Ausbau am Dockpult. set = [Teil, Stufe]
  TS.BOAT = [
    { id: 'boot', n: 'U-Boot „Orka“', d: 'Vier Plätze, eigene Luft, Scheinwerfer. Hält bis 100 m.', c: { schrott: 4, kupfer: 4, quarz: 4, harz: 2 } },
    { id: 'rumpf2', n: 'Verstärkter Rumpf', d: 'Taucht bis 180 m, tief genug für den Graben.', c: { schrott: 4, harz: 4, lumen: 2 }, set: ['hull', 1] },
    { id: 'rumpf3', n: 'Tiefenrumpf', d: 'Taucht bis 260 m. Nur damit erreichst du die Kristallgrotten.', c: { obsidian: 5, schwefel: 2, schrott: 4 }, set: ['hull', 2] },
    { id: 'motor2', n: 'Starker Antrieb', d: 'Fährt um die Hälfte schneller.', c: { kupfer: 5, erz: 4, harz: 2 }, set: ['motor', 1] },
    { id: 'akku2', n: 'Großer Fahrakku', d: 'Doppelte Reichweite.', c: { kupfer: 4, quarz: 3, schwefel: 1 }, set: ['akku', 1] },
    { id: 'arm', n: 'Greifarm', d: 'Sammelt Rohstoffe, ohne dass jemand aussteigt.', c: { schrott: 3, erz: 3, kupfer: 2 }, set: ['arm', 1] },
    { id: 'sonar', n: 'Sonar', d: 'Lässt Rohstoffe im Umkreis aufleuchten und vertreibt Angreifer.', c: { quarz: 5, lumen: 2, kupfer: 2 }, set: ['sonar', 1] }
  ];
  TS.HULL = [100, 180, 260]; TS.PAINT = [['Signalorange', 0xf0590c, 0], ['Lagune', 0x1fa8b0, 3], ['Sonnengelb', 0xf2b81e, 6], ['Koralle', 0xe04a5e, 9], ['Mitternacht', 0x2a3a78, 13], ['Opal', 0x9a6ae0, 18]];
  TS.MODULES = [
    { id: 'gang', n: 'Gang', d: 'Glasröhre, wird von selbst zu Kurve, T-Stück oder Kreuzung.', c: { erz: 2, quarz: 1 } },
    { id: 'kraft', n: 'Kraftwerk', d: 'Strömungsturbine, liefert 8 Strom. An heißen Schloten 16.', c: { erz: 5, kupfer: 3 } },
    { id: 'labor', n: 'Labor', d: 'Bessere Anzüge und Geräte. Braucht 2,5 Strom.', c: { erz: 5, quarz: 3, kupfer: 2 } },
    { id: 'gewaechs', n: 'Gewächshaus', d: 'Tiefenkohl wächst nach, solange Strom da ist. Braucht 2,5.', c: { erz: 4, quarz: 4, faser: 4 } },
    { id: 'kuppel', n: 'Fensterkuppel', d: 'Rundumblick unter Glas. Hier kannst du ausruhen.', c: { quarz: 8, erz: 4, harz: 2 }, need: 'seide' },
    { id: 'schleuse', n: 'Schleuse', d: 'Ein- und Ausstieg. Allein gesetzt gründet sie eine neue Station.', c: { erz: 4, quarz: 2, faser: 1 } },
    { id: 'dock', n: 'Bootsdock', d: 'Hier baust du das U-Boot, rüstest es aus und lädst es auf. Braucht 1 Strom.', c: { erz: 6, kupfer: 3, schrott: 2 }, need: 'wrack' }
  ];
  TS.TANK = [60, 120, 220, 340]; TS.SUIT = [30, 60, 125, 200, 260]; TS.SUITN = ['Riffanzug', 'Tanganzug', 'Panzeranzug', 'Abyss-Anzug', 'Grottenanzug']; TS.ZONES = ['Helles Riff', 'Tangwald', 'Dunkler Graben', 'Kristallgrotten'];
  // Lexikon: [Name, Gruppe, Fundort, Text]
  TS.LEX = {
    funke: ['Funkenbarbe', 'Tiere', 'Riff, 5 bis 20 m', 'Schwimmt in Trupps von einem Dutzend. Erschrickt eine, stiebt der ganze Trupp auseinander und findet nach Sekunden wieder zusammen. Mit ruhiger Hand lässt sie sich greifen, nachts ist sie träge.'],
    falter: ['Scherenfalter', 'Tiere', 'Riff, an Korallen', 'Lebt ein Leben lang zu zweit. Das Paar umkreist sich, während abwechselnd einer an den Polypen zupft und der andere aufpasst.'],
    rochen: ['Sandsegler', 'Tiere', 'Riff, über Sand', 'Gleitet knapp über dem Boden. Kommt ihm etwas Hastiges zu nah, lässt er sich fallen und wirbelt Sand über sich. Wer still wartet, sieht ihn wieder aufsteigen.'],
    kugel: ['Plusterkugel', 'Tiere', 'Riff', 'Neugieriger als klug. Sie schwimmt Tauchern hinterher und mustert sie. Rückt man ihr auf die Schuppen, bläst sie sich auf fast die doppelte Größe auf.'],
    schild: ['Moosrücken', 'Tiere', 'Riff', 'Auf seinem Panzer wächst ein eigener kleiner Algengarten. Alle paar Minuten steigt er zur Oberfläche, holt Luft und kehrt an dieselbe Stelle zurück.'],
    silber: ['Silberling', 'Tiere', 'Tangwald', 'Schwärme aus vierzig und mehr Tieren. Taucht ein Tangschleicher auf, dreht sich der Schwarm zu einer glitzernden Säule, in der kein einzelner Fisch mehr auszumachen ist.'],
    nadel: ['Tangnadel', 'Tiere', 'Tangwald, an Stängeln', 'Hängt senkrecht am Tang und hält ihn für ein gutes Versteck. Nähert man sich, dreht sie sich so, dass der Stängel stets zwischen ihr und dem Betrachter liegt.'],
    jaeger: ['Tangschleicher', 'Tiere', 'Tangwald', 'Der Jäger des Waldes. Er zieht Kreise und kommt näher, sobald man wegsieht. Bei Nacht ist er mutig. Blick halten und anleuchten vertreibt ihn, ein Schreckimpuls sofort.'],
    seide: ['Seidenqualle', 'Tiere', 'Tangwald', 'Steigt in der Dämmerung auf und sinkt am Morgen ab. Ihr Schirm verteilt Druck vollkommen gleichmäßig. Diese Form ist das Vorbild für die Fensterkuppel.'],
    glut: ['Glutqualle', 'Tiere', 'Graben', 'Pulsiert orange im Dunkeln. Das Licht warnt vor den Nesselfäden und wärmt nicht, auch wenn es so aussieht.'],
    aal: ['Geisteraal', 'Tiere', 'Graben', 'Durchscheinend und vier Meter lang. Er folgt jedem Licht und umschwärmt die Helmlampe. Völlig harmlos, aber er rückt sehr nah heran.'],
    laterne: ['Laternenmaul', 'Tiere', 'Graben, Bodennähe', 'Das grüne Lämpchen schwebt einladend im Schwarz. Dahinter warten dreizehn Zahnpaare. Es ist langsam, außer auf den letzten fünf Metern.'],
    kalmar: ['Blinkkalmar', 'Tiere', 'Graben', 'Unterhält sich mit Lichtblitzen. Schaltet man die Lampe an oder aus, blinkt die ganze Gruppe zurück und kommt nachsehen, wer da spricht.'],
    riese: ['Grabenwanderer', 'Tiere', 'Graben, einzeln', 'Über vierzig Meter lang und scheu wie ein Reh. Licht, Hast und Lärm vertreiben ihn. Wer die Lampe löscht und sich treiben lässt, wird umkreist und angesungen. Es scheint nur diesen einen zu geben.'],
    ast: ['Astkoralle', 'Pflanzen und Riffbauer', 'Riff', 'Wächst fingerbreit im Jahr. Die hellen Spitzen sind die jüngsten Teile der Kolonie.'], faecher: ['Seefächer', 'Pflanzen und Riffbauer', 'Riff', 'Stellt sein Netz quer zur Strömung und siebt Nahrung aus dem Wasser.'],
    anemone: ['Wogende Anemone', 'Pflanzen und Riffbauer', 'Riff', 'Halb Tier, halb Teppich. Ihre Arme bewegen sich auch ohne Strömung.'], kelp: ['Riesentang', 'Pflanzen und Riffbauer', 'Tangwald', 'Bis zu 26 Meter hoch. Gasblasen an jedem Blattansatz halten ihn aufrecht.'],
    rotalge: ['Rotlappen', 'Pflanzen und Riffbauer', 'Tangwald', 'Nutzt das blaue Restlicht, mit dem andere Pflanzen nichts anfangen können.'], blasen: ['Blasenkoralle', 'Pflanzen und Riffbauer', 'Alle Zonen', 'Sammelt Sauerstoff in prallen Blasen. Ein Griff füllt die Flasche auf, danach braucht sie eine Weile.'],
    feder: ['Leuchtfeder', 'Pflanzen und Riffbauer', 'Graben', 'Ihr kaltes Blau lockt Kleinstkrebse an, die sich in den Fiedern verfangen.'], pilz: ['Lampenhut', 'Pflanzen und Riffbauer', 'Graben', 'Wächst in Gärten von einigen Dutzend. Kein Pilz, sondern eine Kolonie winziger Polypen.'], roehren: ['Glutwurm', 'Pflanzen und Riffbauer', 'Graben, an Schloten', 'Lebt ohne Sonne von dem, was die Schlote ausspucken.'],
    wrack: ['Schlepper „Hedda“', 'Orte', 'Tangwald, 30 m', 'Sank im Sturm, die Ladung blieb an Bord: Platten aus Druckstahl. Aus ihren Plänen lässt sich der Panzeranzug bauen.'], gerippe: ['Walgerippe', 'Orte', 'Abbruchkante, 45 m', 'Ein ganzer Wald ernährt sich seit Jahrzehnten von diesen Knochen. Ein Bissabdruck an der Rippe misst über einen Meter.'],
    schlot: ['Heiße Schlote', 'Orte', 'Graben, 150 m', 'Vierhundert Grad heißes Wasser. Ein Kraftwerk in der Nähe leistet das Doppelte.'], vorposten: ['Vorposten Neun', 'Orte', 'Graben, 110 m', 'Verlassen, aber nicht zerstört. Im Logbuch steht ein Satz: „Lampen aus, dann kommt er.“ Daneben liegen die Pläne für den Abyss-Anzug.'],
    spiegel: ['Spiegelschwarm', 'Tiere', 'Kristallgrotten', 'Augen hat er keine mehr. Seine Schuppen werfen jedes Licht zurück, deshalb sieht der Schwarm immer so aus wie der Kristall, vor dem er gerade steht.'],
    olm: ['Grottenolm', 'Tiere', 'Kristallgrotten', 'Blind und rosa wie Perlmutt. Er spürt jede Bewegung im Wasser. Wer hastig schwimmt, vertreibt ihn. Wer still bleibt, wird mit den Kiemenbüscheln abgetastet.'],
    krabbe: ['Kristallkrabbe', 'Tiere', 'Kristallgrotten, am Boden', 'Züchtet Kristalle auf ihrem Rücken und hält sich für unsichtbar. Kommt man ihr zu nah, wird aus dem Kristall sehr plötzlich eine rennende Krabbe.'],
    waechter: ['Grottenwächter', 'Tiere', 'Kristallgrotten, auf Runde', 'Ein Panzerfisch, wie er seit Urzeiten nicht mehr vorkommen dürfte. Er zieht immer dieselbe Runde. Licht und Lärm reizen ihn, wer langsam und dunkel vorbeigleitet, bleibt unbemerkt.'],
    kristall: ['Lichtkristall', 'Pflanzen und Riffbauer', 'Kristallgrotten', 'Wächst einen Fingernagel breit im Jahrhundert und leuchtet von innen. Jede Halle hat ihre eigene Farbe.'], schleier: ['Lichtschleier', 'Pflanzen und Riffbauer', 'Kristallgrotten, an der Decke', 'Klebrige Fäden mit einer Lichtperle am Ende. Was hineinschwimmt, bleibt hängen. Taucher zum Glück nicht.'], kelch: ['Opalkelch', 'Pflanzen und Riffbauer', 'Kristallgrotten', 'Seine Kelche füllen sich mit winzigen Schwebeteilchen und schließen sich einmal am Tag für wenige Minuten.'],
    grotte: ['Der Schacht', 'Orte', 'Graben, 180 m', 'Ein Loch im Boden des Grabens, breit genug für ein U-Boot. Von unten schimmert es violett.'], meridian: ['Forschungsboot „Meridian“', 'Orte', 'Kristallgrotten, 240 m', 'Seit Jahrzehnten vermisst. Die Besatzung stieg unverletzt aus und ließ eine Notiz zurück: „Wir bleiben noch ein paar Tage, es ist zu schön.“ Im Schrank hängt der Schnitt für den Grottenanzug.']
  };
  // Ziele: test(g) prüft den Spielstand, at = Kompassmarke
  const has = (g, k) => (g.bag[k] || 0) + (g.store[k] || 0), mod = (g, t) => TS.station.mods.some(m => m.t === t);
  TS.GOALS = [
    { t: 'Sammle 3 Eisenknollen und 1 Quarz', h: 'Sie liegen rund um die Kapsel. Schau sie an und greif zu.', test: g => has(g, 'erz') >= 3 && has(g, 'quarz') >= 1 || g.eq.tank > 0 },
    { t: 'Steig in die Kapsel ein', h: 'Drinnen füllen sich Luft und Energie. Im Notfall reicht auch die Oberfläche.', at: 'home', test: g => g.inside || g.eq.tank > 0 },
    { t: 'Stell die Doppelflasche her', h: 'Am Werkpult in der Kapsel, unter „Herstellen“.', at: 'home', test: g => g.eq.tank > 0 },
    { t: 'Scanne 3 Arten', h: 'Scanner gedrückt halten, bis der Ring voll ist. Alles landet im Lexikon.', test: g => Object.keys(g.lex).length >= 3 },
    { t: 'Iss etwas', h: 'Seetrauben wachsen im Riff. Essen liegt in der Tasche.', test: g => g.stat.ate > 0 },
    { t: 'Stecke einen Gang an die Kapsel', h: 'Kostet 2 Eisenknollen und 1 Quarz. Bauen öffnen, Gang wählen, auf die Kapsel schauen.', at: 'home', test: () => mod(0, 'gang') },
    { t: 'Baue ein Kraftwerk und ein Labor', h: 'Kupfer liegt Richtung Norden am Riffrand.', test: () => mod(0, 'kraft') && mod(0, 'labor') },
    { t: 'Stell den Tanganzug her und tauch in den Tangwald', h: 'Nach Norden fällt das Riff ab. Achte auf die Druckgrenze.', test: g => g.eq.suit > 0 && g.seen[1] },
    { t: 'Finde das Wrack und scanne es', h: 'Es liegt mitten im Tangwald. Folge der Marke im Kompass.', at: 'wrack', test: g => g.lex.wrack },
    { t: 'Ernte Tiefenkohl im eigenen Gewächshaus', h: 'Ein Gewächshaus braucht Strom und etwa dreieinhalb Minuten.', test: g => g.stat.harvest > 0 },
    { t: 'Scanne eine Seidenqualle und baue die Fensterkuppel', h: 'Quallen treiben zwischen den Tangstängeln, nachts weiter oben.', test: () => mod(0, 'kuppel') },
    { t: 'Baue ein Bootsdock und das U-Boot „Orka“', h: 'Das Dock steckst du an die Station. Am Dockpult entsteht dann das Boot.', test: g => !!g.sub },
    { t: 'Tauch mit dem Panzeranzug in den Graben', h: 'Das Labor baut ihn aus Wrackteilen und Harz.', at: 'gerippe', test: g => g.eq.suit > 1 && g.maxD > 75 },
    { t: 'Finde Vorposten Neun', h: 'Er liegt auf einem Sims in 110 m Tiefe. Scanne ihn.', at: 'vorposten', test: g => g.lex.vorposten },
    { t: 'Gründe eine Station unterhalb von 90 m', h: 'Eine Schleuse steht für sich allein. Mit einem Kraftwerk bleibt sie dauerhaft in Betrieb.', test: () => TS.station.mods.some(m => m.t === 'schleuse' && TS.station.bases[m.b].y < -90) },
    { t: 'Begegne dem Grabenwanderer und scanne ihn', h: 'Lampe aus, still treiben lassen, zuhören.', test: g => g.lex.riese },
    { t: 'Rüste die „Orka“ mit dem Tiefenrumpf aus', h: 'Erst der verstärkte Rumpf, dann der Tiefenrumpf. Beides am Dockpult.', test: g => !!g.sub && g.sub.eq.hull > 1 },
    { t: 'Fahr durch den Schacht in die Kristallgrotten', h: 'Der Schacht liegt im Osten des Grabens. Die Marke im Kompass führt dich hin.', at: 'grotte', test: g => g.seen[3] },
    { t: 'Finde das Forschungsboot „Meridian“ und scanne es', h: 'Es liegt in der bernsteinfarbenen Halle.', at: 'meridian', test: g => g.lex.meridian },
    { t: 'Stell den Grottenanzug her', h: 'Titan und Opal gibt es nur in den Grotten. Der Greifarm holt sie ins Boot.', test: g => g.eq.suit > 3 },
    { t: 'Scanne den Grottenwächter', h: 'Licht aus und langsam bleiben, dann zieht er ruhig vorbei.', test: g => g.lex.waechter }
  ];
  // Nach diesem Ziel kam früher keines mehr: ältere Spielstände werden um das eingefügte U-Boot-Ziel verschoben
  TS.goalFrom1 = i => i > 11 ? i + 1 : i;
}
