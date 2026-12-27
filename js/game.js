// game.js – Spielstand, Taucher, Steuerung, Ablauf
'use strict';
{
  const { clamp, lerp, damp, smooth, V, C } = TS, W = TS.world, S = TS.station, F = TS.fauna, A = TS.atmo, U = TS.U, UI = TS.ui, X = TS.audio, SIM = TS.sim, D = TS.divers, $ = id => document.getElementById(id);
  const KEY = 'tiefsee-station.v1', OPT = 'tiefsee-station.opt', I = TS.ITEMS;
  const G = TS.game = { playing: false, session: null };
  const store = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } } };
  const opt = TS.opt = { vol: .8, mus: .7, sens: 1, q: 'auto', inv: 0 };
  try { const o = JSON.parse(store.get(OPT) || '{}'); for (const k in opt) if (typeof o[k] === typeof opt[k]) opt[k] = o[k]; if (!['auto', 'low', 'high'].includes(opt.q)) opt.q = 'auto'; } catch (e) { }
  X.vol = opt.vol; X.music = opt.mus;
  G.saveOpt = () => { store.set(OPT, JSON.stringify(opt)); X.vol = opt.vol; X.music = opt.mus; X.setVol(); applyQ(); };

  /* ================= Spielstand ================= */
  const fresh = () => ({ v: 1, at: 0, t: A.DAY * .12, day: 0, pos: [0, 0, 0], yaw: 0, pitch: 0, ...SIM.personal(), store: {}, lex: {}, goal: 0, taken: {}, air: {}, stat: { ate: 0, harvest: 0 }, seen: [1, 0, 0], clock: 0, end: 0, bases: [], mods: [] });
  G.fresh = () => fresh();
  let g = TS.g = fresh();
  const n = (v, a, b, d) => Number.isFinite(+v) ? clamp(+v, a, b) : d;
  // Nur bekannte Felder und Zahlen übernehmen, auch bei eingefügten Codes
  const clean = o => {
    if (!o || o.v !== 1 || !Array.isArray(o.mods) || !Array.isArray(o.bases) || !o.bases.length) return null; const f = fresh();
    ['at', 'day', 'maxD', 'clock', 'end', 'goal', 'home', 'base'].forEach(k => { f[k] = n(o[k], 0, 1e14, 0); }); f.goal = Math.min(f.goal | 0, TS.GOALS.length); f.t = n(o.t, 0, A.DAY, 60); f.yaw = n(o.yaw, -1e4, 1e4, 0); f.pitch = n(o.pitch, -1.5, 1.5, 0); f.inside = !!o.inside; f.pos = [n((o.pos || [])[0], -305, 305, 0), n((o.pos || [])[1], -210, 3, -8), n((o.pos || [])[2], -458, 158, 0)];
    const cap = { tank: 3, suit: 3 }; for (const k in f.eq) f.eq[k] = n((o.eq || {})[k], 0, cap[k] || 1, 0) | 0; f.hp = n(o.hp, 1, 100, 100); f.o2 = n(o.o2, 0, 340, 60); f.en = n(o.en, 0, 200, 100); f.food = n(o.food, 0, 100, 80);
    for (const k in I) { const a = n((o.bag || {})[k], 0, 999, 0) | 0, b = n((o.store || {})[k], 0, 9999, 0) | 0; if (a) f.bag[k] = a; if (b) f.store[k] = b; } for (const k in TS.LEX) if ((o.lex || {})[k]) f.lex[k] = 1; for (const k in o.taken || {}) if (W.nodes[k]) f.taken[k] = n(o.taken[k], 0, 1e12, 0); f.stat.ate = n((o.stat || {}).ate, 0, 1e9, 0); f.stat.harvest = n((o.stat || {}).harvest, 0, 1e9, 0); f.seen = [0, 1, 2].map(i => (o.seen || [])[i] ? 1 : 0);
    f.bases = o.bases.slice(0, 60).map(b => b && ({ x: n(b.x, -310, 310, 0), y: n(b.y, -200, -2, -11), z: n(b.z, -460, 160, 0), e: n(b.e, 0, 1e5, 30) })); f.mods = o.mods.slice(0, 500).filter(m => m && S.TYPES.includes(m.t) && f.bases[m.b]).map(m => ({ t: m.t, b: m.b | 0, i: m.i | 0, j: m.j | 0, g: n(m.g, 0, 1, 0) }));
    return f.mods.some(m => m.t === 'kapsel') ? f : null;
  };
  const pack = () => { g.pos = [P.x, P.y, P.z].map(v => Math.round(v * 100) / 100); g.at = Date.now(); g.bases = S.bases.map(b => b && ({ x: b.x, y: b.y, z: b.z, e: Math.round(b.e || 0) })); g.mods = S.mods.map(m => ({ t: m.t, b: m.b, i: m.i, j: m.j, g: Math.round((m.d.g || 0) * 1000) / 1000 })); return JSON.stringify(g); };
  let cloudT = 0, cloudBusy = false, cloudDoc = null, saved = null;
  const save = G.save = (now) => { if (!G.playing || me.dead || SIM.shared()) return false; const s = pack(); // Gemeinsame Partien werden nie gespeichert
    saved = s; const ok = store.set(KEY, s); if (cloudDoc && !cloudBusy && (now || Date.now() - cloudT > 60000)) { cloudBusy = true; cloudT = Date.now(); cloudDoc.set({ data: s, at: g.at }).catch(() => { }).finally(() => { cloudBusy = false; }); } return ok || !!cloudDoc; };
  const readSave = s => { try { return clean(JSON.parse(s)); } catch (e) { return null; } };
  // Privater Spielstand im eigenen Konto, falls verfügbar
  const cloud = async () => {
    try { if (!window.claude || !claude.use) return; const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]); if (!db || !user) return; const id = await user.id(); if (!id) return; const d = db.doc('data/users/' + id + '/spielstand'); const s = await d.get(); if (s.metadata && s.metadata.fromCache && !s.exists) return; cloudDoc = d; TS.cloud = true; const c = s.exists && readSave(s.data().data); if (c && !G.playing && (!saved || c.at > (readSave(saved) || { at: 0 }).at)) { saved = s.data().data; titleButtons(); } } catch (e) { /* ohne Konto bleibt der lokale Spielstand */ }
  };

  /* ================= Welt aufbauen ================= */
  const cv = $('view'); let R, scene, cam, hand, pr = 1, q = 1; const P = V(), vel = V(), dir = V(0, 0, -1), LT = V(); let yaw = 0, pitch = 0;
  const me = SIM.me = SIM.player(0, '', '#FF7A1A', g); me.P = P; me.dir = dir; SIM.players = [me];
  const inv = {}, touchMove = { x: 0, y: 0, on: false }; let build = null, plan = null, target = null, scan = { k: null, v: 0 }, shake = 0, hurt = 0, hpSeen = 100, bob = 0, frame = 0, clk = 0, transit = 0, songT = 9, lastSafe = 0, scanHeld = false, busy = false;
  const maxPr = () => Math.min(devicePixelRatio || 1, opt.q === 'high' ? 2 : opt.q === 'low' ? 1 : 1.6), applyQ = () => { q = opt.q === 'low' ? .68 : 1; pr = maxPr(); if (R) resize(); W.dirty(); };
  const resize = () => { const w = innerWidth, h = innerHeight; R.setPixelRatio(pr); R.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 84 : 72; cam.updateProjectionMatrix(); };
  const tick = () => new Promise(r => setTimeout(r, 0));
  const boot = async () => {
    const bar = $('load').firstElementChild, say = async (p, t) => { bar.style.width = p + '%'; $('load').lastElementChild.textContent = t; await tick(); };
    UI.init();
    try { R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance', stencil: false }); } catch (e) { $('load').innerHTML = '<span>Dieses Gerät stellt kein WebGL bereit. Bitte einen aktuellen Browser verwenden oder die Grafikbeschleunigung einschalten.</span>'; return; }
    TS.renderer = R; R.outputColorSpace = THREE.LinearSRGBColorSpace; R.info.autoReset = true; R.setClearColor(0x04202a, 1);
    scene = new THREE.Scene(); cam = TS.cam = new THREE.PerspectiveCamera(72, 1, .07, 420); pr = maxPr(); q = opt.q === 'low' ? .68 : 1; resize();
    await say(12, 'Licht wird gebrochen'); TS.makeTextures(); await say(26, 'Meeresboden wird geformt'); W.build(); W.terrain(scene); await say(48, 'Korallen und Tang wachsen'); W.scatter(); W.meshes(scene); await say(66, 'Wrack und Schlote werden versenkt'); W.buildLandmarks(scene); A.build(scene);
    await say(76, 'Fische schlüpfen'); F.build(scene); F.reset(); S.init(scene); D.init(scene); hand = new THREE.Mesh(TS.handGeo(), TS.mat({}, { gloss: .5, side: THREE.DoubleSide })); hand.visible = false; hand.frustumCulled = false; scene.add(hand);
    // Boje an der Oberfläche über der Kapsel
    { const b = new TS.GB(); b.cyl(.9, .5, .7, 18, { c: 0xf0590c }); b.cyl(.92, .92, .16, 18, { at: [0, .1, 0], c: 0xf4f0e4 }); b.cyl(.07, .12, 1.9, 8, { at: [0, 1.2, 0], c: 0xf4f0e4 }); b.ball(.2, 10, { at: [0, 2.2, 0], c: 0xf0590c, e: 1.5 }); b.cyl(.02, .02, 6, 5, { at: [0, -3.1, 0], c: 0x2a3238 }); G.buoy = new THREE.Mesh(b.build(), TS.mat({}, { gloss: .3 })); scene.add(G.buoy); }
    await say(90, 'Kapsel wird abgesetzt'); setup(fresh()); saved = store.get(KEY); if (saved && !readSave(saved)) saved = null; titleView();
    document.body.classList.remove('loading'); $('load').hidden = true; $('start').hidden = false; titleButtons(); requestAnimationFrame(loop); cloud(); G.ready = true; dispatchEvent(new Event('tiefsee-bereit'));
  };
  G.mySave = () => saved && readSave(saved);
  const titleButtons = () => { $('sGo').textContent = saved ? 'Weiterspielen' : 'Abtauchen'; $('sNew').textContent = 'Neues Spiel'; $('sNew').hidden = !saved; };
  // Spielstand in die Welt übertragen
  const setup = s => {
    g = TS.g = me.s = s; S.clear(); if (!s.bases.length) { s.bases = [{ x: 0, y: W.height(0, 0) + 2.1, z: 0, e: 40 }]; s.mods = [{ t: 'kapsel', b: 0, i: 0, j: 0 }]; s.pos = [0, s.bases[0].y + 1.62, .9]; s.yaw = -Math.PI / 4; }
    S.bases = s.bases.map(b => b && ({ ...b })); s.mods.forEach(m => S.add(m.t, m.b, m.i, m.j, m.t === 'gewaechs' ? { g: m.g || 0 } : {})); S.refresh(); S.tick(.001, 1);
    P.set(...s.pos); yaw = s.yaw; pitch = s.pitch; vel.set(0, 0, 0); if (g.inside && !S.walk(P.x, P.z, g.base)) { const m = S.mods.find(q2 => q2.b === g.base && (q2.t === 'kapsel' || q2.t === 'schleuse')) || S.mods.find(q2 => q2.t === 'kapsel'); g.base = m.b; placeIn(m); }
    me.dead = me.rest = false; me.seenZ = [...g.seen]; me.yaw = yaw; me.pitch = pitch; hpSeen = g.hp; pend.clear(); SIM.sleeping = false; transit = 0; setLamp(false); target = null; scan = { k: null, v: 0 }; G.stopBuild(true); F.reset(); W.dirty(); hurt = 0;
  };
  const titleView = () => { G.playing = false; UI.hide(); $('title').hidden = false; $('dialog').hidden = true; hand.visible = false; UI.layout(); D.set([]); if (document.pointerLockElement) document.exitPointerLock(); };
  const start = s => { setup(s); G.playing = true; $('title').hidden = true; UI.hide(); hand.visible = true; $('fade').classList.remove('on'); $('goalT').textContent = ''; goalShown = -1; showGoal(); };
  const play = (s, neu) => {
    X.start(); $('fade').classList.add('on'); setTimeout(() => {
      SIM.role = 'solo'; SIM.players = [me]; me.id = 0; start(s); lock(); save();
      if (neu) setTimeout(() => UI.radio('„Kapsel gelandet, Tiefe elf Meter. Luke unten in der Mitte. Die Flasche reicht für eine Minute, also bleib in der Nähe.“', 11), 900);
    }, 380);
  };
  /* ---------- Gemeinsame Partie: js/net/ gibt Rolle, Taucher und Sitzung vor ---------- */
  G.begin = (s, role, players, session) => { X.start(); SIM.role = role; SIM.players = players; G.session = session; start(s); W.dirty(); };
  G.end = () => { SIM.role = 'solo'; SIM.players = [me]; me.id = 0; G.session = null; clearKeys(); $('fade').classList.remove('on'); setup(fresh()); titleView(); titleButtons(); X.hush(false); };
  G.dive = () => { X.start(); lock(); }; G.clearKeys = () => clearKeys();
  $('sGo').onclick = () => { const s = saved && readSave(saved); play(s || fresh(), !s); };
  $('sNew').onclick = () => UI.dialog('Neues Spiel beginnen?', 'Dein jetziger Spielstand wird dabei überschrieben.', [['Neu beginnen', () => play(fresh(), true), 1], ['Behalten']]);
  $('sHelp').onclick = () => { UI.show('menue'); $('body').querySelector('.keys').previousElementSibling.scrollIntoView(); }; $('sSet').onclick = () => UI.show('menue');

  /* ================= Lager und Kosten ================= */
  G.have = k => SIM.have(me, k); G.can = c => SIM.can(me, c); G.count = () => SIM.count(me); G.cap = () => SIM.cap(me); G.hasLab = () => SIM.hasLab(me);
  // Einziger Weg, etwas in der Welt zu bewirken: selbst entscheiden oder den Gastgeber fragen
  const pend = new Map(), KEEP = ['craft', 'build', 'remove', 'harvest', 'scan'];
  const ask = G.ask = (type, q = {}) => { if (SIM.role === 'client') { G.session.ask(type, q); return true; } const ok = SIM.act(me, type, q); if (ok && KEEP.includes(type)) save(); return ok; };
  // Offenes Menü nachführen, wenn sich Lager, Tasche oder Station geändert haben
  let stale = false, pressed = false; addEventListener('pointerdown', () => { pressed = true; }, true); ['pointerup', 'pointercancel'].forEach(t => addEventListener(t, () => { pressed = false; }, true));
  G.touch = () => { stale = true; }; const refresh = () => { if (!stale || pressed) return; stale = false; if (UI.open && G.playing && ['tasche', 'herstellen', 'bauen', 'lexikon', 'ziele'].includes(UI.tab)) UI.show(UI.tab, 1); };

  /* ================= Menüaktionen ================= */
  G.panel = k => { if (!G.playing || me.dead) return; G.stopBuild(true); if (document.pointerLockElement) { wantUnlock = true; document.exitPointerLock(); } clearKeys(); UI.show(k); X.hush(true); };
  G.closePanel = () => { UI.hide(); X.hush(false); if (G.playing) lock(); };
  G.action = (a, k) => {
    const sfx = X.on ? X.sfx : new Proxy({}, { get: () => () => 0 });
    if (['eat', 'store', 'storeall', 'take', 'craft'].includes(a)) { ask(a, { k }); if (SIM.role !== 'client') UI.show(a === 'craft' ? 'herstellen' : 'tasche', 1); }
    if (a === 'build') { G.closePanel(); startBuild(k); } if (a === 'demo') { G.closePanel(); startBuild('weg'); }
    if (a === 'lex') { UI.sel = k; UI.show('lexikon'); sfx.click(); } if (a === 'resume') G.closePanel();
    if (a === 'save') UI.toast(save(true) ? 'Gespeichert' : 'Speichern nicht möglich. Nimm den Code unten mit.', null, 1);
    if (a === 'quit') { if (SIM.shared()) { TS.net.askQuit(); return; } save(true); titleView(); titleButtons(); X.hush(false); }
    if (a === 'link') TS.net.shareLink();
    if (a === 'q') { opt.q = k; G.saveOpt(); UI.show('menue', 1); } if (a === 'inv') { opt.inv = +k; G.saveOpt(); UI.show('menue', 1); }
    if (a === 'code') { const c = btoa(pack()); $('code').value = c; $('code').select(); (navigator.clipboard ? navigator.clipboard.writeText(c) : Promise.reject()).then(() => UI.toast('Code kopiert', null, 1), () => UI.toast('Code markiert. Bitte von Hand kopieren.')); }
    if (a === 'load') { let s = null; try { s = readSave(atob($('code').value.trim())); } catch (e) { } if (!s) { UI.toast('Dieser Code ist unvollständig'); return; } UI.dialog('Diesen Spielstand laden?', `Tag ${s.day + 1}, ${s.mods.length} Module, ${Object.keys(s.lex).length} Lexikoneinträge.${saved ? '\nDein jetziger Spielstand wird überschrieben.' : ''}`, [['Laden', () => play(s), 1], ['Abbrechen']]); }
  };

  /* ================= Bauen ================= */
  const startBuild = t => { build = t; document.body.classList.add('building'); $('buildbar').hidden = false; $('bbOk').textContent = t === 'weg' ? 'Abbauen' : UI.touch ? 'Hier bauen' : 'Bauen (Klick)'; $('bbNo').textContent = UI.touch ? 'Abbrechen' : 'Abbrechen (X)'; };
  let placeT = -9; G.stopBuild = quiet => { build = plan = null; document.body.classList.remove('building'); $('buildbar').hidden = true; if (S.ghost) S.ghost.visible = false; if (S.mark) S.mark = null; };
  const lookMod = () => { let best = null, bs = .9; for (const m of S.mods) { const p = S.pos(m); LT.set(p[0], p[1] + 1.3, p[2]).sub(P); const d = LT.length(), o = LT.normalize().dot(dir); if (d < 20 && o > bs) { bs = o; best = m; } } return best; };
  G.place = () => {
    if (!build) return; if (build === 'weg') { if (plan) { if (ask('remove', { m: SIM.key(plan) })) G.stopBuild(); } return; }
    if (!plan || !plan.ok) { X.on && X.sfx.no(); return; } if (!SIM.can(me, TS.MODULES.find(m => m.id === build).c)) { UI.toast('Dafür fehlen Rohstoffe'); X.on && X.sfx.no(); return; }
    if (clk - placeT < .5) return; placeT = SIM.role === 'client' ? clk : -9; ask('build', plan.neu ? { t: build, neu: 1, x: plan.x, z: plan.z } : { t: build, b: plan.b, i: plan.i, j: plan.j });
  };

  /* ================= Eingabe ================= */
  const typing = t => ['TEXTAREA', 'INPUT', 'SELECT'].includes(t.tagName); // Tippen löst keine Spieltasten aus
  const keys = {}; let wantUnlock = false, dragLook = false, md = null, lockFails = 0;
  const clearKeys = () => { for (const k in keys) keys[k] = false; scanHeld = false; touchMove.on = false; touchMove.x = touchMove.y = 0; };
  const active = () => G.playing && !UI.open && $('dialog').hidden && !me.dead;
  const lock = () => { if (UI.touch || lockFails > 4) return; if (!cv.requestPointerLock) { dragLook = true; return; } try { const p = cv.requestPointerLock(); if (p && p.catch) p.catch(() => { dragLook = true; }); } catch (e) { dragLook = true; lockFails++; } };
  // Verweigert der Browser die Mausbindung, wird mit gedrückter Taste umgesehen
  document.addEventListener('pointerlockerror', () => { dragLook = true; lockFails++; });
  document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement) { dragLook = false; lockFails = 0; md = null; } else { if (!wantUnlock && active()) G.panel('menue'); wantUnlock = false; } });
  const look = (dx, dy, k) => { yaw -= dx * k * opt.sens; pitch = clamp(pitch - dy * k * opt.sens * (opt.inv ? -1 : 1), -1.5, 1.5); };
  addEventListener('keydown', e => {
    if (typing(e.target)) return; const k = e.code; if (!$('dialog').hidden) return;
    if (UI.open) { if (k === 'Escape' || k === 'Tab' && G.playing && !e.shiftKey && document.activeElement === document.body || k === 'KeyI') { e.preventDefault(); G.closePanel(); } return; } if (!active() || e.metaKey || e.ctrlKey || e.altKey) return;
    if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Slash', 'Quote'].includes(k)) e.preventDefault(); UI.setTouch(false); if (e.repeat) return; keys[k] = true;
    if (k === 'KeyE' || k === 'Enter') use(); if (k === 'KeyF') toggleLamp(); if (k === 'Tab' || k === 'KeyI') G.panel('tasche'); if (k === 'KeyB') build ? G.stopBuild() : G.panel('bauen'); if (k === 'KeyL') G.panel('lexikon'); if (k === 'KeyQ') firePulse(); if (k === 'Escape') build ? G.stopBuild() : G.panel('menue'); if (k === 'KeyX' && build) G.stopBuild(); if (k === 'KeyR') scanHeld = true;
  });
  addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'KeyR') scanHeld = false; }); addEventListener('blur', clearKeys);
  // Maus, Stift und Finger
  const fingers = new Map();
  cv.addEventListener('pointerdown', e => {
    X.start(); if (!active()) return; e.preventDefault();
    if (e.pointerType === 'touch') { UI.setTouch(true); try { cv.setPointerCapture(e.pointerId); } catch (x) { } const mv = e.clientX < innerWidth * .42 && ![...fingers.values()].some(f => f.mv); fingers.set(e.pointerId, { mv, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY }); if (mv) { const s = $('stick'), r = s.offsetWidth / 2; s.style.left = clamp(e.clientX - r, 6, innerWidth) + 'px'; s.style.top = clamp(e.clientY - r, 6, innerHeight - r * 2 - 6) + 'px'; s.style.bottom = 'auto'; s.classList.add('on'); touchMove.on = true; } return; }
    UI.setTouch(false);
    if (document.pointerLockElement === cv) { if (e.button === 0) build ? G.place() : use(); if (e.button === 2) scanHeld = true; } else if (dragLook) { md = { x: e.clientX, y: e.clientY, m: 0, b: e.button }; try { cv.setPointerCapture(e.pointerId); } catch (x) { } if (e.button === 2) scanHeld = true; else lock(); } else lock();
  });
  cv.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') { const f = fingers.get(e.pointerId); if (!f || !active()) return; if (f.mv) { const m = 56; let dx = (e.clientX - f.sx) / m, dy = (e.clientY - f.sy) / m; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } touchMove.x = dx; touchMove.y = dy; $('stick').firstElementChild.style.transform = `translate(${dx * 42}px,${dy * 42}px)`; } else { look(e.clientX - f.x, e.clientY - f.y, .0052 * clamp(1000 / innerWidth, .8, 1.5)); f.x = e.clientX; f.y = e.clientY; } return; }
    if (!active()) return; if (document.pointerLockElement === cv) look(clamp(e.movementX, -200, 200), clamp(e.movementY, -200, 200), .0021); else if (md) { const dx = e.clientX - md.x, dy = e.clientY - md.y; md.m += Math.abs(dx) + Math.abs(dy); md.x = e.clientX; md.y = e.clientY; look(dx, dy, .004); }
  });
  const up = e => { const f = fingers.get(e.pointerId); if (f) { fingers.delete(e.pointerId); if (f.mv) { touchMove.on = false; touchMove.x = touchMove.y = 0; const s = $('stick'); s.classList.remove('on'); s.style.left = s.style.top = s.style.bottom = ''; s.firstElementChild.style.transform = ''; } return; } if (e.button === 2) scanHeld = false; if (md) { if (md.m < 6 && md.b === 0 && active()) build ? G.place() : use(); md = null; } };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); addEventListener('mouseup', e => { if (e.button === 2) scanHeld = false; });
  ['contextmenu', 'gesturestart', 'gesturechange', 'dblclick'].forEach(t => document.addEventListener(t, e => { if (!typing(e.target)) e.preventDefault(); }, { passive: false }));
  document.addEventListener('touchend', () => X.start(), { passive: true }); document.addEventListener('pointerdown', () => X.start(), { passive: true });
  addEventListener('touchstart', () => { if (!G.playing) UI.setTouch(true); }, { passive: true });
  const tb = { fast: false };
  document.querySelectorAll('#touch [data-t]').forEach(b => { const t = b.dataset.t, off = () => { if (t === 'scan') scanHeld = false; if (t === 'up' || t === 'down') { tb[t] = false; } if (t !== 'fast' && t !== 'lamp') b.classList.remove('on'); }; b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); X.start(); if (!active()) return; try { b.setPointerCapture(e.pointerId); } catch (x) { } if (t !== 'lamp') b.classList.add('on'); if (t === 'use') build ? G.place() : use(); if (t === 'scan') scanHeld = true; if (t === 'lamp') toggleLamp(); if (t === 'up' || t === 'down') tb[t] = true; if (t === 'build') { b.classList.remove('on'); build ? G.stopBuild() : G.panel('bauen'); } if (t === 'pulse') firePulse(); if (t === 'fast') { tb.fast = !tb.fast; b.classList.toggle('on', tb.fast); } }); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); });
  const setLamp = on => { me.lamp = on; document.querySelector('#touch [data-t=lamp]').classList.toggle('on', on); };
  const toggleLamp = () => { if (!me.lamp && g.en < 1) { UI.toast('Akku leer. In der Station lädt er auf.'); return; } setLamp(!me.lamp); me.blink = true; X.on && X.sfx.lamp(); };
  const firePulse = () => { if (!g.eq.pulse || g.inside) return; ask('pulse'); };

  /* ================= Ziel vor Augen: greifen, einsteigen, scannen ================= */
  const spot = V(), consider = (list, x, y, z, range, o) => { spot.set(x - P.x, y - P.y, z - P.z); const d = spot.length(); if (d > range) return; const a = d < .7 ? 1 : spot.dot(dir) / d; const min = o.wide || (d < 1.6 ? .55 : .86); if (a < min) return; const s = (1 - a) * 5 + d / range * .6 - (o.pri || 0); if (!list.b || s < list.s) { list.s = s; list.b = o; } };
  const findTarget = () => {
    const L = {}; if (build) return null;
    if (g.inside) {
      for (const m of S.mods) { if (m.b !== g.base) continue; const p = S.pos(m); if (Math.hypot(p[0] - P.x, p[2] - P.z) > 6) continue; const D = (k, h, o) => { const q2 = S.diag(k, 2.2); consider(L, p[0] + q2[0], p[1] + h, p[2] + q2[2], 2.6, { wide: .72, ...o }); };
        if (m.t === 'kapsel' || m.t === 'schleuse') consider(L, p[0], p[1] + .1, p[2], 3.1, { t: 'out', m, n: 'Abtauchen', wide: .62 });
        if (m.t === 'kapsel') { D(0, 1.2, { t: 'panel', k: 'herstellen', n: 'Werkpult' }); D(1, 1.1, { t: 'panel', k: 'tasche', n: 'Lager' }); D(2, .7, { t: 'sleep', n: 'Koje', sub: restTxt() }); }
        if (m.t === 'schleuse') { D(0, 1.1, { t: 'panel', k: 'tasche', n: 'Lager' }); }
        if (m.t === 'labor') { D(0, 1.2, { t: 'panel', k: 'herstellen', n: 'Laborpult' }); D(1, 1.2, { t: 'panel', k: 'herstellen', n: 'Laborpult' }); D(2, 1.2, { t: 'panel', k: 'lexikon', n: 'Probenregal', sub: 'Lexikon öffnen' }); }
        if (m.t === 'gewaechs') for (let k = 0; k < 4; k++) D(k, .7, { t: 'harvest', m, n: m.d.g >= 1 ? 'Tiefenkohl ernten' : 'Tiefenkohl wächst', sub: m.d.g >= 1 ? '' : Math.floor((m.d.g || 0) * 100) + ' Prozent' + (S.bases[m.b].on ? '' : ', kein Strom') });
        if (m.t === 'kraft') { const B = S.bases[m.b]; D(0, 1.2, { t: 'panel', k: 'bauen', n: `Leistung ${m.out || 8} Strom`, sub: `Speicher ${Math.round(B.e)} von ${B.cap}` }); }
        if (m.t === 'kuppel') for (let k = 0; k < 4; k++) D(k, .5, { t: 'sleep', n: 'Bank', sub: restTxt() });
      }
    } else {
      for (const o of nearNodes) if (g.taken[o.id] === undefined) consider(L, o.x, o.y + .15, o.z, 3.6, { t: 'node', o, n: I[o.k][0], pri: .15 });
      W.air.forEach((o, i) => { if (Math.abs(o.x - P.x) < 5 && Math.abs(o.z - P.z) < 5) consider(L, o.x, o.y + .5, o.z, 3.8, { t: 'air', i, o, n: 'Blasenkoralle', sub: (g.air[i] || 0) > g.clock ? 'füllt sich wieder' : 'Luft holen' }); });
      for (const m of S.mods) if (m.t === 'kapsel' || m.t === 'schleuse') { const p = S.pos(m); consider(L, p[0], p[1] + (P.y < p[1] ? -.4 : 1.2), p[2], 6.4, { t: 'in', m, n: 'Einsteigen', wide: .5 }); }
      for (const G2 of F.groups) if (G2.k === 'funke' && !G2.off) for (const e of G2.m) consider(L, e.p.x, e.p.y, e.p.z, 2.5, { t: 'fish', e, n: 'Funkenbarbe greifen', wide: .9 });
    }
    return L.b || null;
  };
  const restTxt = () => me.rest ? 'Warte auf die anderen' : A.sunInfo(g.t).day < .4 ? 'Bis zum Morgen ausruhen' : 'Bis zum Abend ausruhen';
  let nearNodes = [];
  const use = () => {
    const t = target; if (!t || transit > 0) return; const s = X.on ? X.sfx : new Proxy({}, { get: () => () => 0 });
    if (t.t === 'node') { const i = t.o.id; if (SIM.role === 'client') { if (SIM.count(me) >= SIM.cap(me) && !SIM.near(me)) { UI.toast('Die Tasche ist voll'); s.no(); return; } pend.set(i, clk + 2.5); g.taken[i] = g.clock; W.dirty(); } ask('node', { i }); target = null; }
    else if (t.t === 'air') ask('air', { i: t.i });
    else if (t.t === 'fish') { ask('fish', { g: t.e.G.n, j: t.e.j }); target = null; }
    else if (t.t === 'in') enter(t.m); else if (t.t === 'out') leave(t.m); else if (t.t === 'panel') { s.click(); G.panel(t.k); }
    else if (t.t === 'harvest') { if (t.m.d.g >= 1) ask('harvest', { m: SIM.key(t.m) }); else s.no(); }
    else if (t.t === 'sleep') { if (!me.rest) ask('rest'); }
  };
  const placeIn = m => P.set(...SIM.placeIn(m, SIM.shared() ? me.id : 0));
  // Durch die Luke: die eigene Figur ist sofort drüben, der Gastgeber prüft und zieht nach
  const pass = (m, type, go) => { transit = 1; X.on && X.sfx.hatch(); $('fade').classList.add('on'); setTimeout(() => { if (transit !== 1) return; transit = 0; $('fade').classList.remove('on'); if (!G.playing || me.dead || !S.mods.includes(m) || !ask(type, { m: SIM.key(m) })) return; go(); vel.set(0, 0, 0); }, 380); };
  const enter = m => pass(m, 'enter', () => { Object.assign(g, { inside: true, base: m.b, home: m.b }); placeIn(m); pitch *= .3; if (me.lamp) toggleLamp(); save(true); });
  const leave = m => pass(m, 'leave', () => { g.inside = false; g.o2 = TS.TANK[g.eq.tank]; P.set(...SIM.exitSpot(m, yaw)); pitch = -.05; bubbles(P.x, P.y - .2, P.z, 40, 1, .015, .04); if (!S.bases[m.b].on) UI.toast('Diese Station hat keinen Strom'); });

  // Scanner: Tiere vor Pflanzen vor Orten
  const PLANTS = ['ast', 'faecher', 'anemone', 'kelp', 'rotalge', 'blasen', 'feder', 'pilz', 'roehren'];
  const findScan = () => {
    let b = null, bs = 9; const c = (k, x, y, z, range, r, pri, e) => { spot.set(x - P.x, y - P.y, z - P.z); const d = spot.length(); if (d > range) return; const a = Math.acos(clamp(spot.dot(dir) / (d || 1), -1, 1)) - Math.atan2(r, d); if (a > .13) return; const s = Math.max(a, 0) * 4 + d / range * .3 + pri + (g.lex[k] ? .8 : 0); if (s < bs) { bs = s; b = { k, d, e, x, y, z }; } };
    for (const e of F.list) if (e.p.y > -400) { if (e.k === 'riese') { for (let i = -1; i < 2; i++) c('riese', e.p.x + e.f.x * i * 13, e.p.y + e.f.y * i * 13, e.p.z + e.f.z * i * 13, 42, 4, -.5, e); } else c(e.k, e.p.x, e.p.y, e.p.z, 16, e.L * .4, 0, e); }
    for (const k of PLANTS) { const t = W.types[k]; for (const o of t.list) { if (o.hide || Math.abs(o.x - P.x) > 8 || Math.abs(o.z - P.z) > 8) continue; if (k === 'kelp') c(k, o.x, clamp(P.y, o.y, o.y + o.s * 9), o.z, 8, .5, .4); else c(k, o.x, o.y + .5 * o.s, o.z, 8, .5 * o.s, .35); } }
    for (const k in W.landmarks) { const l = W.landmarks[k]; c(k, l.x, l.y + 1, l.z, l.r + 9, l.r * .5, .2); } return b;
  };

  /* ================= Ziele ================= */
  let goalShown = -1;
  const showGoal = () => { if (goalShown === g.goal) return; goalShown = g.goal; const q2 = TS.GOALS[g.goal]; $('goal').hidden = !q2; if (q2) { $('goalT').textContent = q2.t; $('goalH').textContent = q2.h; } };

  /* ================= Rückmeldungen der Regeln ================= */
  const bubbles = (x, y, z, n, r, s0, s1, v) => { for (let i = 0; i < n; i++) A.bubble(x + (Math.random() - .5) * 2 * r, y + (Math.random() - .5) * r, z + (Math.random() - .5) * 2 * r, s0 + Math.random() * s1, v); };
  const nearMe = (x, y, z, r) => Math.hypot(x - P.x, y - P.y, z - P.z) < r, nameOf = id => { const p = SIM.byId(id); return p ? p.name : 'Jemand'; };
  // Was nur diese Person betrifft
  const SAY = {
    toast: (t, i, k) => UI.toast(t, i, k), radio: (t, d) => UI.radio(t, d), sfx: (n, a) => { if (X.on && X.sfx[n]) X.sfx[n](a); }, song: v => X.song(v),
    dark: () => { setLamp(false); UI.toast('Akku leer'); },
    back: ids => { ids.forEach(i => { pend.delete(i); delete g.taken[i]; }); W.dirty(); },
    built: (t, ok, neu) => { placeT = -9; if (ok && build === t && (neu || !SIM.can(me, TS.MODULES.find(m => m.id === t).c))) G.stopBuild(); },
    force: o => { me.seq = o.seq; Object.assign(g, { inside: o.inside, base: o.base }); P.set(...o.pos); vel.set(0, 0, 0); W.dirty(); },
    rescue: o => {
      me.dead = true; me.seq = o.seq; clearKeys(); G.stopBuild(true); UI.hide(); $('fade').classList.add('on'); if (document.pointerLockElement) { wantUnlock = true; document.exitPointerLock(); }
      setTimeout(() => { if (!G.playing) return; Object.assign(g, { inside: true, base: o.base, home: o.base }); P.set(...o.pos); vel.set(0, 0, 0); hurt = 0; hpSeen = g.hp; setLamp(false); me.dead = false; transit = 0; save(true); UI.dialog('Gerade noch gerettet', o.why + '\nDie Rettungsleine hat dich in die Station gezogen.' + (o.lost ? ` ${o.lost} ${o.lost === 1 ? 'Teil ist' : 'Teile sind'} dabei verloren gegangen.` : ''), [['Weiter', () => { $('fade').classList.remove('on'); lock(); }, 1]]); }, 900);
    }
  };
  G.say = me.say = (type, ...d) => { if (SAY[type]) SAY[type](...d); };
  // Was in der gemeinsamen Welt geschehen ist, egal durch wen
  const WORLD = {
    take: ([i]) => { const o = W.nodes[i]; pend.delete(i); nearGlow.length = 0; if (nearMe(o.x, o.y, o.z, 30)) bubbles(o.x, o.y + .2, o.z, 5, .15, .014, 0, .6); if (target && target.o === o) target = null; },
    air: ([i]) => { const o = W.air[i]; if (nearMe(o.x, o.y, o.z, 40)) bubbles(o.x, o.y + .6, o.z, 26, .4, .03, .05); },
    add: ([t, b, i, j, , by]) => { const m = S.at(b, i, j); if (!m) return; const p = S.pos(m); if (nearMe(p[0], p[1], p[2], 70)) { X.on && X.sfx.build(); bubbles(p[0], p[1] + 1.3, p[2], 46, 3, .02, .05); } if (!g.inside && !me.dead) for (const o of S.solids) pushOut(o); if (SIM.shared() && by !== me.id) UI.toast(`${nameOf(by)}: ${TS.MODULES.find(x => x.id === t).n}`, 'mod:' + t); },
    lex: ([k, by]) => { const L = TS.LEX[k]; UI.toast((SIM.shared() && by !== me.id ? nameOf(by) + ': ' : '') + L[0] + ' im Lexikon', 'lex:' + k, 1); X.on && X.sfx.found(); UI.sel = k; if (k === 'wrack') UI.radio('Baupläne gefunden: Panzeranzug bis 125 m.', 8); if (k === 'vorposten') UI.radio('„Lampen aus, dann kommt er.“ Dazu die Pläne für den Abyss-Anzug.', 8); if (k === 'seide') UI.radio('Bauplan gefunden: Fensterkuppel.', 5); },
    goal: () => { X.on && X.sfx.goal(); UI.toast('Ziel erreicht', null, 1); showGoal(); save(); },
    day: ([d]) => UI.radio(`Tag ${d + 1}`, 3),
    hatch: ([b, i, j, by]) => { if (by === me.id) return; const m = S.at(b, i, j); if (!m) return; const p = S.pos(m); if (nearMe(p[0], p[1], p[2], 25)) { X.on && X.sfx.hatch(); bubbles(p[0], p[1] + 1.5, p[2], 24, 3, .02, .04); } },
    pulse: ([by]) => { const q = SIM.byId(by); if (!q || !nearMe(q.P.x, q.P.y, q.P.z, 60)) return; if (q === me) shake = .5; X.on && X.sfx.pulse(); bubbles(q.P.x + q.dir.x * 2, q.P.y + q.dir.y * 2, q.P.z + q.dir.z * 2, 40, 1.5, .03, 0); },
    rest: ([by, n, of]) => { if (by === me.id) me.rest = true; UI.toast(by === me.id ? `Du ruhst dich aus. ${n} von ${of} sind so weit.` : `${nameOf(by)} ruht sich aus (${n} von ${of}). Ruht ihr alle, vergeht die Zeit.`); },
    sleep: () => { transit = 2; UI.hide(); X.hush(false); $('fade').classList.add('on'); },
    wake: ([night]) => { transit = 0; me.rest = false; save(); $('fade').classList.remove('on'); UI.radio(night ? 'Morgenlicht fällt durch das Riff.' : 'Es dämmert. Unten beginnt etwas zu leuchten.', 4); },
    end: () => setTimeout(() => { if (!G.playing) return; if (document.pointerLockElement) { wantUnlock = true; document.exitPointerLock(); } clearKeys(); UI.dialog(`Er hat ${SIM.shared() ? 'euch' : 'dich'} gesehen`, 'Der Grabenwanderer zieht noch einen Kreis, dann schließt sich das Dunkel hinter ihm. ' + (SIM.shared() ? 'Euer' : 'Dein') + ' Eintrag ist der erste, der je über ihn geschrieben wurde.\n\nTag ' + (g.day + 1) + ', ' + S.mods.length + (S.mods.length === 1 ? ' Modul, ' : ' Module, ') + Object.keys(g.lex).length + ' Lexikoneinträge.\n\nDanke fürs Spielen. Fast-Shift_J Studios', [['Weiter tauchen', () => lock(), 1]]); }, 3500)
  };
  SIM.onWorld = (type, d) => { if (!G.playing) return; if (WORLD[type]) WORLD[type](d); stale = true; };

  /* ================= Bewegung ================= */
  const pushOut = o => { const dx = P.x - o.x, dy = P.y - o.y, dz = P.z - o.z, r = o.r + .45, d = Math.hypot(dx, dy, dz); if (d < r) { const k = d > .01 ? r / d : 1; P.set(o.x + dx * k, o.y + dy * k, o.z + dz * k); if (d < .01) P.y += r; } };
  const acc = V(), side = V();
  const swim = dt => {
    let mx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + touchMove.x, mz = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) - touchMove.y, my = (keys.Space || tb.up ? 1 : 0) - (keys.KeyC || tb.down ? 1 : 0);
    const fast = keys.ShiftLeft || keys.ShiftRight || tb.fast; side.set(Math.cos(yaw), 0, -Math.sin(yaw)); acc.set(0, 0, 0).addScaledVector(dir, mz).addScaledVector(side, mx); acc.y += my; const l = acc.length(); if (l > 1) acc.divideScalar(l);
    const sc = fast && g.eq.scoot && g.en > 1 && l > .1, sp = (g.eq.fins ? 4.7 : 3.5) * (sc ? 2.15 : fast ? 1.35 : 1); me.motor = !!sc;
    vel.lerp(acc.multiplyScalar(sp), 1 - Math.exp(-(l > .1 ? 2.6 : 1.5) * dt)); if (l < .1) vel.y -= .02 * dt; P.addScaledVector(vel, dt);
    // Weltgrenze: sanfte Gegenströmung
    const ex = Math.max(0, Math.abs(P.x) - 290), ez = P.z > 150 ? P.z - 150 : P.z < -448 ? P.z + 448 : 0; if (ex || ez) { P.x -= Math.sign(P.x) * Math.min(ex, 1) * dt * 7; P.z -= Math.sign(ez) * Math.min(Math.abs(ez), 1) * dt * 7; if (!G.edge) { G.edge = 9; UI.toast('Die Strömung drückt dich zurück'); } }
    const h = W.height(P.x, P.z) + .85; if (P.y < h) { P.y = h; if (vel.y < 0) vel.y *= -.1; } if (P.y > .22) { P.y = .22; if (vel.y > 0) vel.y = 0; }
    for (const o of S.solids) if (Math.abs(o.x - P.x) < 6 && Math.abs(o.z - P.z) < 6) pushOut(o); for (const o of nearSolids) pushOut(o);
    me.fast = !!fast; me.moving = l > .2;
  };
  let nearSolids = [];
  const walk = dt => {
    let mx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + touchMove.x, mz = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) - touchMove.y; const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; } const sp = 3 * (keys.ShiftLeft || tb.fast ? 1.5 : 1), s = Math.sin(yaw), c = Math.cos(yaw);
    vel.x = damp(vel.x, (mx * c - mz * s) * sp, 11, dt); vel.z = damp(vel.z, (-mx * s - mz * c) * sp, 11, dt); vel.y = 0; const x = P.x + vel.x * dt, z = P.z + vel.z * dt;
    if (S.walk(x, z, g.base)) { P.x = x; P.z = z; } else if (S.walk(x, P.z, g.base)) { P.x = x; vel.z = 0; } else if (S.walk(P.x, z, g.base)) { P.z = z; vel.x = 0; } else vel.set(0, 0, 0);
    const v = Math.hypot(vel.x, vel.z), o = bob; bob += v * dt * 1.9; if (Math.floor(bob / Math.PI) !== Math.floor(o / Math.PI) && v > .8 && X.on) X.sfx.step(); P.y = damp(P.y, S.bases[g.base].y + 1.62 + Math.abs(Math.sin(bob)) * .045 * clamp(v / 2), 12, dt); me.motor = false; me.fast = !!(keys.ShiftLeft || tb.fast); me.moving = l > .2;
  };

  /* ================= Ablauf ================= */
  const pl = [], PS = { id: -1, pos: P, dir, speed: 0, lamp: false, inside: false, day: 1, hp: 100, t: 0, frame: 0, pulse: false, blink: false, zone: 0 }; let last = 0, ft = 16, ftN = 0, good = 0, saveT = 0, lowT = 0, wasAir = false;
  // Ein Zeitschritt: eigene Bewegung, dann Regeln (selbst entschieden oder vom Gastgeber), dann Anzeige
  const sim = dt => {
    const ses = G.session; if (ses) ses.pre(dt); if (!G.playing) return; if (G.edge) G.edge = Math.max(0, G.edge - dt);
    me.yaw = yaw; me.pitch = pitch; SIM.aim(me);
    if (frame % 12 === 0) { nearNodes = W.nodes.filter(o => Math.abs(o.x - P.x) < 7 && Math.abs(o.z - P.z) < 7); nearSolids = W.solids.filter(o => Math.abs(o.x - P.x) < 9 && Math.abs(o.z - P.z) < 9); }
    me.moving = me.fast = me.motor = false; if (transit <= 0 && !me.dead) { if (g.inside) walk(dt); else swim(dt); } else vel.set(0, 0, 0); me.speed = vel.length(); me.scan = scanHeld && !build;
    for (const [i, t] of pend) if (clk > t) { pend.delete(i); delete g.taken[i]; W.dirty(); } // unbeantwortete Anfrage
    if (SIM.role === 'client') ses.follow(dt); else SIM.step(dt); if (ses && G.playing) ses.post(dt); if (G.playing) show(dt);
  };
  const show = dt => {
    const { day } = A.sunInfo(g.t), dep = Math.max(0, -P.y), air = me.air, B = S.bases[g.base], pw = B && B.on, tank = TS.TANK[g.eq.tank], zid = W.zoneId(P.x, P.z), lim = TS.SUIT[g.eq.suit];
    if (air !== wasAir && !g.inside) X.on && X.sfx.splash(); wasAir = air;
    const drop = hpSeen - g.hp; hpSeen = g.hp; if (drop > 0 && !me.dead) { hurt = Math.min(1, hurt + drop / 22); if (drop > 4) { shake = .6; X.on && X.sfx.hurt(); } }
    if (dep > lim && !g.inside && Math.random() < dt * .7) { X.on && X.sfx.creak(); shake = .25; }
    const warn = g.inside ? (!pw && g.base !== 0 ? 'Kein Strom, die Luft wird knapp' : '') : dep > lim ? `Zu tief für den ${TS.SUITN[g.eq.suit]}` : g.o2 < tank * .18 && !air ? 'Sauerstoff wird knapp' : g.food < 10 ? 'Du brauchst etwas zu essen' : ''; UI.text('warn', warn); if ((lowT -= dt) < 0 && !g.inside && !air && (g.o2 < tank * .18 || dep > lim)) { lowT = g.o2 < 8 ? 1.1 : 2.4; X.on && X.sfx.low(); }
    // Ziele, Scanner, Bauvorschau
    if (frame % 2 === 0) { target = findTarget(); if (build === 'weg') { plan = lookMod(); UI.text('bbText', plan ? 'Abbauen: ' + ((TS.MODULES.find(m => m.id === plan.t) || {}).n || 'Kapsel') : 'Schau auf ein Modul'); $('bbOk').disabled = !plan; } else if (build) { plan = S.plan(build, P, dir, g.inside ? 2.4 : 4.6); S.showGhost(build, plan); UI.text('bbText', plan.ok ? TS.MODULES.find(m => m.id === build).n + (plan.neu ? ', neue Station' : ' rastet hier ein') : plan.why); $('bbOk').disabled = !plan.ok; } }
    if (scanHeld && !build) { const s = findScan(), known = s && g.lex[s.k]; if (s && !known && g.en < 1) { UI.prompt('', 'Akku leer'); } else if (s && !known) { if (scan.k !== s.k) { scan = { k: s.k, v: 0 }; } const o = scan.v; scan.v += dt / (s.k === 'riese' ? 4.5 : 1.7); if (Math.floor(o * 9) !== Math.floor(scan.v * 9) && X.on) X.sfx.scan(scan.v); UI.prompt('', s.k === 'riese' ? 'Etwas Riesiges' : 'Unbekannt', Math.min(99, Math.floor(scan.v * 100)) + ' Prozent erfasst'); if (scan.v >= 1) { scan = { k: null, v: 0 }; ask('scan', { k: s.k }); } } else { scan.v = 0; UI.prompt('', s ? TS.LEX[s.k][0] : 'Kein Ziel', s ? 'schon im Lexikon' : 'Tier, Pflanze oder Ort anvisieren'); } UI.ring(scan.v); SC = s; }
    else { scan.v = 0; SC = null; UI.ring(0); UI.prompt(target ? 'E' : '', target ? target.n : '', target && target.sub); } $('cross').classList.toggle('hit', !!target); if (frame % 6 === 0) { document.querySelector('#touch .big').classList.toggle('hot', !!target || !!(plan && plan.ok)); document.querySelector('#touch [data-t=pulse]').hidden = !g.eq.pulse; showGoal(); refresh(); }
    if ((saveT += dt) > 25) { saveT = 0; save(); }
    const e = F.giant, gd = e.p.distanceTo(P); if ((songT -= dt) < 0) { songT = 9 + Math.random() * 14; if (gd < 170 && zid === 2) X.song(clamp(1.1 - gd / 170, .12, 1)); }
    X.update(dt, { z: A.zone || [1, 0, 0], dep, inside: g.inside, power: pw, speed: me.speed, o2: g.o2, day, motor: me.motor, out: air, exhale: () => bubbles(P.x + dir.x * .5 + side.x * .15, P.y - .18, P.z + dir.z * .5 + side.z * .15, 9, .15, .012, .022) });
    hud(dep, lim, zid, tank);
  };
  let SC = null;
  const hud = (dep, lim, zid, tank) => {
    UI.vital('o2', g.o2, tank, String(Math.ceil(g.o2)), g.o2 < tank * .18); UI.vital('hp', g.hp, 100, String(Math.ceil(g.hp)), g.hp < 25); UI.vital('en', g.en, SIM.eMax(me), String(Math.round(g.en)), g.en < 10); UI.vital('food', g.food, 100, String(Math.round(g.food)), g.food < 10);
    const d = g.inside ? -S.bases[g.base].y : dep; UI.text('dNum', String(Math.round(d))); UI.text('dMax', 'Anzug bis ' + lim + ' m'); UI.text('dZone', (g.inside ? 'In der Station' : TS.ZONES[zid]) + ', ' + (() => { const x = A.sunInfo(g.t); return x.day > .75 ? 'Tag' : x.day < .25 ? 'Nacht' : g.t < A.DAY * .3 || g.t > A.DAY * .9 ? 'Morgen' : 'Abend'; })()); if (hud.o !== (dep > lim)) { hud.o = dep > lim; $('depth').classList.toggle('over', hud.o); }
    if (frame % 3 === 0) { const marks = [], add = (x, z, goal) => { const dd = Math.hypot(x - P.x, z - P.z); if (dd > 6 || goal) marks.push({ a: Math.atan2(x - P.x, -(z - P.z)), d: Math.round(dd), goal }); }; S.bases.forEach((b, i) => { if (b && S.mods.some(m => m.b === i) && !(g.inside && g.base === i)) add(b.x, b.z); }); const q2 = TS.GOALS[g.goal]; if (q2 && q2.at && q2.at !== 'home') { const l = W.landmarks[q2.at]; add(l.x, l.z, 1); } for (const p of SIM.others()) marks.push({ a: Math.atan2(p.P.x - P.x, -(p.P.z - P.z)), d: Math.round(p.P.distanceTo(P)), c: p.color }); UI.compass(-yaw, marks); }
    const hh = $('hurt'); hurt = Math.max(0, hurt - .016); const o = Math.round(Math.max(hurt, g.hp < 25 ? .35 : 0, g.o2 <= 0 ? .5 : 0) * 50) / 50; if (hud.h !== o) { hud.h = o; hh.style.opacity = o; }
  };
  const glows = () => { // Leuchtpunkte für Kristalle, Pflanzen, Schlote und Ziele
    const px = P.x, pz = P.z; for (const o of nearGlow) A.addGlow(o[0], o[1], o[2], o[3], o[4], o[5]);
    if (frame % 40 === 0 || !nearGlow.length) { nearGlow.length = 0; const add = (o, dy, c, s, k) => { if (nearGlow.length < 190) nearGlow.push([o.x, o.y + dy, o.z, c, s, k]); }; for (const o of W.nodes) if (o.k === 'lumen' && g.taken[o.id] === undefined && Math.hypot(o.x - px, o.z - pz) < 60) add(o, .3, [.1, .9, .8], 1.1, .5); if (P.y < -45) for (const [k, dy, c, s, i] of [['feder', 1, [.1, .75, .85], 1.5, .16], ['pilz', .6, [.4, .3, 1], 1.3, .2], ['roehren', 1, [1, .3, .08], 1.2, .2]]) for (const o of W.types[k].list) if (Math.hypot(o.x - px, o.z - pz) < 48) add(o, dy * o.s, c, s * o.s, i); for (const v of W.vents) if (Math.hypot(v[0] - px, v[2] - pz) < 110) nearGlow.push([v[0], v[1], v[2], [1, .42, .1], 4, .55]); }
    if (target && target.t === 'node') A.addGlow(target.o.x, target.o.y + .2, target.o.z, [1, .48, .1], .9, .55 + .2 * Math.sin(clk * 5)); if (SC && !g.lex[SC.k]) A.addGlow(SC.x, SC.y, SC.z, [1, .48, .1], 1 + scan.v, .5);
    if (W.vents && Math.hypot(W.landmarks.schlot.x - px, W.landmarks.schlot.z - pz) < 90) for (const v of W.vents) if (Math.random() < .3) A.bubble(v[0] + (Math.random() - .5) * .4, v[1], v[2] + (Math.random() - .5) * .4, .03 + Math.random() * .05, 1.8);
    if (frame % 5 === 0) for (const o of W.air) if (Math.hypot(o.x - px, o.z - pz) < 45 && Math.random() < .3 && !((g.air[W.air.indexOf(o)] || 0) > g.clock)) A.bubble(o.x + (Math.random() - .5) * .5, o.y + .7, o.z + (Math.random() - .5) * .5, .02 + Math.random() * .03);
    for (const m of S.mods) if (S.bases[m.b].on) { const p = S.pos(m); if (Math.hypot(p[0] - px, p[2] - pz) < 90 && !(g.inside && G.playing)) for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; if (m.t !== 'gang') A.addGlow(p[0] + Math.sin(a) * 3.26, p[1] + .3, p[2] + Math.cos(a) * 3.26, [1, .45, .1], .55, .5); } }
  }, nearGlow = [];
  const lights = () => { pl.length = 0; S.lights(pl); D.lights(pl); if (W.vents) for (const v of W.vents) pl.push([v[0], v[1] + .3, v[2], 13, 1.6, .55, .12]); if (P.y < -45) { for (const e of F.list) if ((e.k === 'glut' || e.k === 'laterne' || e.k === 'aal') && e.p.y > -400) { const c = e.k === 'glut' ? [.9, .35, .08] : e.k === 'aal' ? [.15, .45, .6] : [.25, .8, .5]; pl.push([e.p.x, e.p.y, e.p.z, 7, c[0] * e.gl, c[1] * e.gl, c[2] * e.gl]); } const r = F.giant; if (r.gl > .1) pl.push([r.p.x, r.p.y - 5, r.p.z, 46, .12 * r.gl, .95 * r.gl, 1.15 * r.gl]); }
    const c = cam.position; pl.forEach(l => { l.d = Math.hypot(l[0] - c.x, l[1] - c.y, l[2] - c.z) - l[3] * .6; }); pl.sort((a, b) => a.d - b.d); for (let i = 0; i < 4; i++) { const l = pl[i]; if (l && l.d < 60) { U.uPL.value[i].set(l[0], l[1], l[2], l[3]); U.uPC.value[i].set(l[4], l[5], l[6]); } else { U.uPL.value[i].set(0, 0, 0, .01); U.uPC.value[i].set(0, 0, 0); } } };
  const HF = V(), HR = V(), HU = V();
  const view = dt => {
    if (!G.playing) { // Titelbild: ruhige Kamerafahrt um die Kapsel
      const a = clk * .045 + .9, side1 = cam.aspect > 1 ? 1 : 0, r = cam.aspect > 1 ? 11.5 : 17; cam.position.set(Math.sin(a) * r, S.bases[0].y + 1.6 + Math.sin(clk * .13) * .7, Math.cos(a) * r); cam.position.y = Math.max(cam.position.y, W.height(cam.position.x, cam.position.z) + 1.3); cam.lookAt(S.bases[0].x - Math.cos(a) * 3.6 * side1, S.bases[0].y + 1.1, S.bases[0].z + Math.sin(a) * 3.6 * side1); cam.updateMatrixWorld(); P.copy(cam.position); cam.getWorldDirection(dir);
      Object.assign(PS, { t: clk, frame }); F.think(dt, [PS], S.solids); F.draw(dt, cam.position, 1); D.lineup(cam, clk); D.update(dt, clk, cam); S.tick(dt, 1); X.update(dt, { z: [1, 0, 0], dep: 9, inside: false, power: false, speed: 0, o2: 99, title: true }); return;
    }
    F.draw(dt, P, A.sunInfo(g.t).day); shake = Math.max(0, shake - dt * 1.6); const sw = g.inside ? 0 : 1, s2 = shake * shake * .09; cam.position.set(P.x + Math.sin(clk * .7) * .03 * sw, P.y + Math.sin(clk * .93) * .045 * sw, P.z); cam.rotation.set(pitch + Math.sin(clk * .8) * .006 * sw + (Math.random() - .5) * s2, yaw + (Math.random() - .5) * s2, Math.sin(clk * .55) * .009 * sw - (side.dot(vel)) * .012 * sw, 'YXZ'); cam.updateMatrixWorld();
    hand.visible = !g.inside && !build; if (hand.visible) { HF.set(0, 0, -1).applyQuaternion(cam.quaternion); HR.set(1, 0, 0).applyQuaternion(cam.quaternion); HU.set(0, 1, 0).applyQuaternion(cam.quaternion); const k = G.hk = damp(G.hk || 0, scanHeld ? 1 : 0, 9, dt), sp = clamp(me.speed / 5), asp = Math.min(1, cam.aspect / 1.2); hand.position.copy(cam.position).addScaledVector(HF, .62 + k * .04).addScaledVector(HR, (.36 - k * .12) * asp + Math.sin(clk * 1.1) * .006).addScaledVector(HU, -.29 + k * .05 + Math.sin(clk * (1.5 + sp * 3)) * .007 * (1 + sp * 1.6)); hand.scale.setScalar(UI.touch ? .74 : .86); hand.quaternion.copy(cam.quaternion); hand.rotateY(.16 - k * .1); hand.rotateX(.1 - sp * .12); }
    if (SIM.shared()) D.set(SIM.others()); D.update(dt, clk, cam);
  };
  const loop = now => {
    requestAnimationFrame(loop); let raw = now - last; last = now; const shared = SIM.shared() && G.playing; if (raw > 400) raw = shared ? 400 : 16; const dt = shared ? raw / 1000 : Math.min(raw / 1000, .05); if (document.hidden) return; frame++;
    const paused = !shared && G.playing && !active() && !me.dead && transit <= 0; if (paused && frame % 3) return; // im Menü reicht ein Drittel der Bilder. Gemeinsame Partien laufen weiter
    // Auflösung an die Leistung anpassen
    if (opt.q === 'auto' && !paused && document.hasFocus && raw < 200) { ft = lerp(ft, raw, .06); if (++ftN > 50) { if (ft > 21 && pr > .62) { pr = Math.max(.62, pr * (ft > 30 ? .8 : .9)); ftN = 0; good = 0; if (pr < .85 && q > .8) { q = .8; W.dirty(); } resize(); } else if (ft < 17.6 && pr < maxPr() && ++good > 500) { pr = Math.min(maxPr(), pr * 1.08); good = -600; ftN = 0; resize(); } } }
    if (!paused) clk += dt; if (shared) { const n = Math.max(1, Math.ceil(dt / .05)); for (let i = 0; i < n && G.playing; i++) sim(dt / n); } else if (G.playing && !paused && !me.dead) sim(dt); view(paused ? 0 : dt); if (frame % 90 === 0 && !G.playing) W.dirty();
    A.update(cam.position, G.playing ? g.t : A.DAY * .26, paused ? 0 : dt, G.playing && g.inside, pr * innerHeight / 900);
    const lv = me.lamp && G.playing ? 1 : 0; U.uLamp.value = damp(U.uLamp.value, lv * (g.eq.lamp ? 2.9 : 1.7), 14, dt); U.uLampRange.value = g.eq.lamp ? 2.1 : 1; U.uLampPos.value.copy(cam.position); cam.getWorldDirection(U.uLampDir.value);
    glows(); lights(); A.flushGlow(); W.stream(cam.position, g.taken, q); const y = Math.sin(clk * .9) * .11; G.buoy.position.set(.9, y, .5); G.buoy.rotation.set(Math.sin(clk * .8) * .08, 0, Math.cos(clk * .7) * .09); G.buoy.visible = Math.hypot(P.x, P.z) < 160;
    R.render(scene, cam);
  };
  addEventListener('resize', () => R && resize()); document.addEventListener('visibilitychange', () => { if (!document.hidden) return; if (SIM.shared() && G.playing) TS.net.abandon(); else save(true); }); addEventListener('pagehide', () => save(true));
  // Für Tests und Neuladen
  G.dbg = { P, me, active, set: o => { if (o.pos) P.set(...o.pos); if (o.yaw !== undefined) yaw = o.yaw; if (o.pitch !== undefined) pitch = o.pitch; if (o.lamp !== undefined) me.lamp = o.lamp; vel.set(0, 0, 0); W.dirty(); }, enter, leave, startBuild, use, get target() { return target; }, get plan() { return plan; }, hold: v => { scanHeld = v; }, get yaw() { return yaw; }, info: () => ({ pr, ft, calls: R.info.render.calls, tri: R.info.render.triangles }), scene: () => scene, step: k => { for (let i = 0; i < k; i++) { frame++; clk += .05; sim(.05); } } };
  const hot = window.claude && claude.hot; if (hot && hot.snapshot) hot.snapshot(() => { save(true); return { on: G.playing }; });
  boot();
}
