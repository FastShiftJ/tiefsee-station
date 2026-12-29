// alarm.js – Notfälle in der Station: Lecks und Stromausfall. Repariert wird von Hand, zu mehreren geht es schneller
// Zustand in g.em: { next, n, leaks: [{n, b, i, j, k, f}], fuses: [{n, b, i, j, k}] }, Wasserstand in bases[b].wet
'use strict';
{
  const { clamp, damp, V, GB } = TS, S = TS.station, A = TS.atmo, U = TS.U, R = Math.random, rr = (a, b) => a + R() * (b - a);
  const AL = TS.alarm = { enabled: true }, g = () => TS.g, HITS = 9; AL.fresh = () => ({ next: 0, n: 1, leaks: [], fuses: [] });
  const em = () => g().em || (g().em = AL.fresh()), nameOf = t => ({ kapsel: 'in der Kapsel', labor: 'im Labor', gewaechs: 'im Gewächshaus', kraft: 'im Kraftwerk', kuppel: 'in der Kuppel', schleuse: 'in der Schleuse' })[t] || 'im Dock';
  AL.leaks = b => em().leaks.filter(l => l.b === b); AL.fuses = b => em().fuses.filter(l => l.b === b); AL.busy = b => AL.leaks(b).length + AL.fuses(b).length; AL.wet = b => (S.bases[b] && S.bases[b].wet) || 0;
  AL.spot = l => { const m = S.at(l.b, l.i, l.j); if (!m) return null; const p = S.pos(m), d = S.diag(l.k, 2.7); return [p[0] + d[0], p[1] + 2.05, p[2] + d[2], d[3]]; };
  const find = (list, n) => list.find(l => l.n === n);

  /* ---------- Weltänderungen, auf allen Geräten gleich ---------- */
  const drop = (k, n) => { const e = em(); e[k] = e[k].filter(l => l.n !== n); };
  AL.DO = {
    leak: ([n, b, i, j, k]) => { em().leaks.push({ n, b, i, j, k, f: 0 }); }, mend: ([n, f]) => { const l = find(em().leaks, n); if (l) l.f = f; if (f >= 1) drop('leaks', n); },
    fuse: ([n, b, i, j, k]) => { em().fuses.push({ n, b, i, j, k }); }, fused: ([n]) => drop('fuses', n), alarm: () => { }, calm: () => { }
  };
  AL.gone = (b, i, j) => { const e = em(), ok = l => l.b !== b || l.i !== i || l.j !== j; e.leaks = e.leaks.filter(ok); e.fuses = e.fuses.filter(ok); };

  /* ---------- Regeln beim Gastgeber und allein ---------- */
  const rooms = b => S.mods.filter(m => m.b === b && m.t !== 'gang'), emit = (...a) => TS.sim.emit(...a);
  const mix = a => { const o = [...a]; for (let i = o.length - 1; i > 0; i--) { const j = R() * (i + 1) | 0; [o[i], o[j]] = [o[j], o[i]]; } return o; };
  AL.start = (b, kind) => {
    const e = em(), rs = mix(rooms(b)); if (!rs.length) return false; const deep = S.bases[b].y < -60, crew = TS.sim.humans().filter(p => p.s.inside && p.s.base === b).length; let m = rs[0];
    if (kind === 'strom') { const kr = rs.find(q => q.t === 'kraft') || rs[0], list = [kr, ...rs.filter(q => q !== kr)]; for (let i = 0; i < 3; i++) { const q = list[i % list.length]; emit('fuse', e.n++, b, q.i, q.j, (1 + i + (q.t === 'kraft' ? 0 : R() * 4 | 0)) % 4); } m = kr; }
    else for (let i = 0; i < Math.min(rs.length, 1 + (deep ? 1 : 0) + (crew > 2 ? 1 : 0)); i++) emit('leak', e.n++, b, rs[i].i, rs[i].j, R() * 4 | 0);
    emit('alarm', kind, b, m.t); return true;
  };
  let t = 0;
  AL.rules = dt => {
    const G = g(), e = em(); if ((t -= dt) > 0) return; t = 1; if (!e.next) e.next = G.clock + rr(330, 520); if (!AL.enabled || G.clock < e.next || e.leaks.length || e.fuses.length) return;
    // Nur, wo jemand in der Nähe ist und genug Station zum Reparieren steht
    const c = S.bases.map((B, b) => b).filter(b => S.bases[b] && S.mods.filter(m => m.b === b).length >= 4 && TS.sim.humans().some(p => { const h = S.bases[b]; return p.s.inside ? p.s.base === b : !p.s.ride && Math.hypot(p.P.x - h.x, p.P.z - h.z) < 60; }));
    if (!c.length || TS.sim.sleeping) { e.next = G.clock + 25; return; } e.next = G.clock + rr(480, 860); const b = c[R() * c.length | 0]; AL.start(b, S.mods.some(m => m.b === b && m.t === 'kraft') && R() < .45 ? 'strom' : 'leck');
  };
  const done = (b, p) => { if (!AL.busy(b)) { emit('calm', b); TS.sim.humans().forEach(q => { if (q.s.inside && q.s.base === b || q === p) q.say('tally', 'notfall', 1); }); } };
  AL.ACT = {
    mend(p, { n }) { const l = find(em().leaks, n), s = l && AL.spot(l); if (!s || !p.s.inside || p.s.base !== l.b || Math.hypot(s[0] - p.P.x, s[2] - p.P.z) > 4 || g().clock < (p.mendT || 0)) return false; p.mendT = g().clock + .24; const f = Math.round((l.f + 1 / HITS) * 1000) / 1000 >= .99 ? 1 : l.f + 1 / HITS; emit('mend', n, f, p.id); if (f >= 1) { p.say('tally', 'leck', 1); done(l.b, p); } return true; },
    fuse(p, { n }) { const l = find(em().fuses, n), s = l && AL.spot(l); if (!s || !p.s.inside || p.s.base !== l.b || Math.hypot(s[0] - p.P.x, s[2] - p.P.z) > 4) return false; emit('fused', n, p.id); p.say('tally', 'sicherung', 1); done(l.b, p); return true; }
  };
  // Wasserstand steigt mit jedem offenen Leck, danach pumpt die Station ab
  AL.tick = (dt, B, b) => { const n = AL.leaks(b).length; B.wet = clamp((B.wet || 0) + (n ? n * .0115 : B.wet > 0 ? -(B.gen > B.use ? .06 : .035) : 0) * dt); if (B.wet > .94) B.short = 1; else if (B.wet < .55) B.short = 0; return !!B.short || AL.fuses(b).length > 0; };

  /* ---------- Darstellung ---------- */
  let jets = [], jm, wm, boxes = [], bg; const planes = new Map();
  AL.init = scene => {
    AL.scene = scene; const own = o => ({ ...U, ...o });
    { const g2 = new GB(), n = 9; for (let q = 0; q < 3; q++) { const a = q * 1.05; for (let i = 0; i < n; i++) { const P = t2 => [0, .1 * t2 - 1.95 * t2 * t2, 1.75 * t2, .03 + .34 * t2], p = P(i / n), s = P((i + 1) / n), c = Math.cos(a), k = Math.sin(a), w = (o, d) => [o[3] * d * c, o[1] + o[3] * d * k, o[2]]; g2.quad(w(p, -1), w(p, 1), w(s, 1), w(s, -1), { c: 0xffffff }); } } const ge = g2.build(), A2 = ge.attributes.aux, P = ge.attributes.position; for (let i = 0; i < A2.count; i++) A2.setXY(i, P.getZ(i) / 1.75, i % 4 === 0 || i % 4 === 3 ? 0 : 1);
      jm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: own({}), vertexShader: 'attribute vec2 aux; varying vec2 vA; varying vec3 vP; void main(){ vA=aux; vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: TS.COMMON + 'varying vec2 vA; varying vec3 vP; void main(){ float n=texture2D(uNoise,vec2(vA.y*.35+vP.x*.1,vA.x*.55-uTime*1.7)).g; float e=1.-pow(abs(vA.y*2.-1.),2.); float a=e*smoothstep(.25,.75,n+.25*(1.-vA.x))*(.85-.35*vA.x); gl_FragColor=vec4(fin(vec3(.55,.78,.85)*(.55+n*.5)),a); }' });
      AL.jet = ge; }
    wm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: own({}), vertexShader: 'varying vec3 vP; void main(){ vec4 w=modelMatrix*vec4(position,1.); w.y+=sin(w.x*2.1+cameraPosition.y*0.)*.0; vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: TS.COMMON + 'varying vec3 vP; void main(){ vec3 E=normalize(vP-cameraPosition); vec2 g=(vec2(texture2D(uNoise,vP.xz*.16+uTime*.05).g,texture2D(uNoise,vP.xz*.19-uTime*.06).g)-.5)*.9; vec3 N=normalize(vec3(g.x,1.,g.y)); float fr=pow(1.-abs(dot(N,E)),2.4); vec3 r=reflect(E,N); vec3 c=mix(vec3(.02,.16,.20),vec3(.5,.62,.62),fr)+vec3(1.,.9,.7)*pow(max(r.y,0.),40.)*.8+vec3(.6,.05,.02)*uAlarm*fr*.6; c+=texture2D(uCaus,vP.xz*.32+uTime*.05).r*.12; gl_FragColor=vec4(fin(c),.55+fr*.4); }' });
    { const b = new GB(); b.box(.5, .62, .14, { c: 0x3a464c, s: 1 }); b.box(.42, .5, .02, { at: [0, 0, .08], c: 0x14191c, s: 1 }); for (let i = 0; i < 3; i++) b.box(.08, .3, .04, { at: [-.12 + i * .12, .02, .1], c: 0xff3a1a, e: 1.8, s: 1 }); b.box(.42, .05, .03, { at: [0, .27, .1], c: 0xf0c020, s: 1 }); bg = b.build(); }
  };
  const flood = m => { const g2 = new GB(), mk = m.mask, r = m.t === 'gang' ? ((mk & ~5) && (mk & ~10) ? 1.7 : 0) : 2.92, seg = 24; if (r) for (let i = 0; i < seg; i++) { const a = i / seg * 6.2832, b = (i + 1) / seg * 6.2832; g2.quad([0, 0, 0], [Math.sin(b) * r, 0, Math.cos(b) * r], [Math.sin(a) * r, 0, Math.cos(a) * r], [0, 0, 0]); } S.DIR.forEach(([a, c], d) => { if (!(mk >> d & 1) && !(m.t === 'gang' && !r && d % 2 === ((mk & 10) ? 1 : 0))) return; const o = r ? r * .93 : 0, e = 3.5, w = 1.16, p = (u, v) => [a * u - c * v, 0, c * u + a * v]; g2.quad(p(o, -w), p(o, w), p(e, w), p(e, -w)); }); return g2.build(); };
  AL.draw = (dt, clk, me) => {
    const s = me.s, e = em(), on = TS.game.playing, here = on && s.inside ? AL.busy(s.base) : 0; U.uAlarm.value = damp(U.uAlarm.value, here ? 1 : 0, 3, dt);
    const list = on ? e.leaks : []; while (jets.length < list.length) { const j = new THREE.Mesh(AL.jet, jm); j.renderOrder = 8; AL.scene.add(j); jets.push(j); } jets.forEach((j, i) => { const l = list[i], p = l && AL.spot(l); j.visible = !!p; if (!p) return; j.position.set(p[0], p[1], p[2]); j.rotation.set(0, p[3], 0); j.scale.setScalar(1.05 - l.f * .75); if (R() < dt * 6) A.addGlow(p[0], p[1], p[2], [.6, .8, .9], .8, .3); });
    const fl = on ? e.fuses : []; while (boxes.length < fl.length) { const j = new THREE.Mesh(bg, S.mOn); AL.scene.add(j); boxes.push(j); } boxes.forEach((j, i) => { const l = fl[i], p = l && AL.spot(l); j.visible = !!p; if (!p) return; j.position.set(p[0], p[1] - .35, p[2]); j.rotation.set(0, p[3], 0); A.addGlow(p[0] + Math.sin(p[3]) * .2, p[1] - .3, p[2] + Math.cos(p[3]) * .2, [1, .22, .08], 1.1, .5 + .4 * Math.sin(clk * 8 + i)); if (R() < dt * 2.5) A.addGlow(p[0], p[1] - .3, p[2], [.7, .85, 1], 2.6, 1.6); });
    for (const m of S.mods) { const w = on ? AL.wet(m.b) : 0; let p = planes.get(m); if (w <= .005) { if (p) p.visible = false; continue; } if (!p || p.mk !== m.mask) { if (p) { p.geometry.dispose(); AL.scene.remove(p); } p = new THREE.Mesh(flood(m), wm); p.mk = m.mask; p.renderOrder = 6; AL.scene.add(p); planes.set(m, p); } const q = S.pos(m); p.visible = true; p.position.set(q[0], q[1] + .02 + w * 1.05 + Math.sin(clk * 1.3 + q[0]) * .012, q[2]); }
    for (const [m, p] of planes) if (!S.mods.includes(m)) { AL.scene.remove(p); p.geometry.dispose(); planes.delete(m); }
  };
  AL.text = (kind, t2) => kind === 'strom' ? 'Stromausfall! Drei Sicherungen sind herausgesprungen. Folgt den roten Lichtern.' : `Wassereinbruch ${nameOf(t2)}! Dichtet das Leck ab, bevor der Strom ausfällt.`;
}
