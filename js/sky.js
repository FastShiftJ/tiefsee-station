// sky.js – Wasseroberfläche, Lichtstrahlen, Schwebteilchen, Blasen, Leuchtpunkte, Tageslauf
'use strict';
{
  const { V, lerp, clamp, smooth, damp, C } = TS, U = TS.U, A = TS.atmo = {};
  const DAY = A.DAY = 720; // Sekunden je Tag
  const own = o => ({ ...U, ...o });

  A.build = scene => {
    // Hintergrundkuppel
    const dome = A.dome = new THREE.Mesh(new THREE.SphereGeometry(230, 24, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms: own({}),
      vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.); }',
      fragmentShader: TS.COMMON + 'varying vec3 vD; void main(){ gl_FragColor=vec4(fin(fogColor(normalize(vD))),1.); }'
    }));
    dome.frustumCulled = false; dome.renderOrder = -10; scene.add(dome);

    // Oberfläche: von unten Snell-Fenster, von oben Spiegelung
    const sg = new THREE.PlaneGeometry(420, 420, 90, 90); sg.rotateX(-Math.PI / 2);
    { const P = sg.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i) / 210, z = P.getZ(i) / 210; P.setX(i, Math.sign(x) * Math.pow(Math.abs(x), 1.9) * 210); P.setZ(i, Math.sign(z) * Math.pow(Math.abs(z), 1.9) * 210); } }
    const surf = A.surf = new THREE.Mesh(sg, new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: own({}),
      vertexShader: `uniform float uTime; varying vec3 vP;
        void main(){ vec3 w=position; w.xz+=cameraPosition.xz; w.y=sin(w.x*.21+uTime*.9)*.11+sin(w.z*.27-uTime*1.1)*.1+sin((w.x+w.z)*.55+uTime*1.7)*.045; vP=w; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: TS.COMMON + `varying vec3 vP;
        vec2 wv(vec2 p){ float t=uTime; vec2 g=vec2(0.);
          g+=(vec2(texture2D(uNoise,p*.021+t*.006).r,texture2D(uNoise,p*.023-t*.005+.4).r)-.5)*.75; g+=(texture2D(uNoise,p*.055-vec2(t*.013,t*.009)).rr-.5)*.45; g+=(texture2D(uNoise,p*.14+vec2(-t*.02,t*.024)).rg-.5)*.16; return g; }
        void main(){
          vec3 E=vP-cameraPosition; float dist=length(E); E/=dist; vec2 g=wv(vP.xz)*(.55+.45*exp(-dist*.02)); vec3 N=normalize(vec3(g.x,1.,g.y));
          vec3 c;
          if(cameraPosition.y<vP.y){
            float ct=dot(E,N); float tir=smoothstep(.735,.655,ct); vec3 r=refract(E,-N,mix(1.33,1.,clamp((.68-ct)*8.,0.,1.)));
            float fr=max(tir,pow(1.-max(ct,0.),4.)); if(dot(r,r)<.01) r=E;
            vec3 rf=reflect(E,-N); vec3 under=fogColor(rf)*1.05+uSunCol*.03*smoothstep(.35,.7,ct);
            vec3 above=skyCol(normalize(vec3(r.x,abs(r.y)+.05,r.z)))*1.05; float rim=smoothstep(.05,.5,tir)*smoothstep(.98,.5,tir); above+=uSunCol*rim*.35;
            c=mix(above,under,fr); float d=max(-cameraPosition.y,0.); 
            c*=mix(vec3(1.),vec3(.72,.97,1.),smoothstep(0.,12.,d));
            float f=1.-exp(-pow(dist*uFogD*1.05,1.3)); c=mix(c,fogColor(E),f);
          } else {
            vec3 rf=reflect(E,N); rf.y=abs(rf.y); float fr=.03+.97*pow(1.-max(dot(N,-E),0.),5.);
            c=mix(uFogCol*.8+uFogTop*.12,skyCol(rf),fr); c+=uSunCol*pow(max(dot(rf,uSunDir),0.),220.)*2.;
            c=mix(c,skyCol(vec3(E.x,.02,E.z)),smoothstep(70.,205.,dist));
          }
          gl_FragColor=vec4(fin(c),1.); }`
    }));
    surf.frustumCulled = false; surf.renderOrder = 5; scene.add(surf);

    // Lichtstrahlen als weiche Bahnen entlang der Sonnenrichtung
    const n = 34, q = new THREE.InstancedBufferGeometry(), seeds = new Float32Array(n * 4), r = TS.rng(3);
    q.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); q.setIndex([0, 1, 2, 0, 2, 3]);
    for (let i = 0; i < seeds.length; i++) seeds[i] = r(); q.setAttribute('sd', new THREE.InstancedBufferAttribute(seeds, 4)); q.instanceCount = n;
    const shafts = A.shafts = new THREE.Mesh(q, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: own({ uStr: { value: 1 } }),
      vertexShader: `attribute vec4 sd; uniform float uTime; uniform vec3 uSunDir; varying vec2 vU; varying float vF; varying vec3 vP; varying float vS;
        void main(){ float L=84.; vec3 ax=-normalize(vec3(uSunDir.x*.75,uSunDir.y,uSunDir.z*.75));
          vec2 mid=cameraPosition.xz-ax.xz/ax.y*(cameraPosition.y);
          vec2 b=mod(sd.xy*L+uTime*.12*(sd.zw-.5)-mid+L*.5,L)-L*.5; float e=1.-smoothstep(L*.32,L*.5,max(abs(b.x),abs(b.y)));
          vec3 o=vec3(b.x+mid.x,-.1,b.y+mid.y); float len=26.+sd.z*24.; vec3 p=o+ax*len*position.y;
          vec3 sdv=normalize(cross(ax,p-cameraPosition)); float w=(.7+sd.w*2.6)*(1.+position.y*.7); p+=sdv*position.x*w;
          vU=vec2(position.x,position.y); vP=p; vS=sd.x*17.+sd.y*5.;
          vF=e*(.45+.55*sin(uTime*(.25+sd.z*.35)+sd.w*20.))*(.35+.65*sd.z);
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: TS.COMMON + `uniform float uStr; varying vec2 vU; varying float vF,vS; varying vec3 vP;
        void main(){ float d=distance(vP,cameraPosition); float s=1.-vU.x*vU.x; s*=s;
          float k=texture2D(uNoise,vec2(vU.x*.10+vS,uTime*.012+vS*.3)).g; s*=smoothstep(.28,.85,k);
          float a=s*vF*smoothstep(1.,.25,vU.y)*smoothstep(0.,.06,vU.y)*smoothstep(1.5,9.,d)*exp(-d*uFogD*.9)*uStr;
          vec3 c=uSunCol*absorb(max(-vP.y,0.))*vec3(.55,.95,1.)*a*.23; gl_FragColor=vec4(c,1.); }`
    }));
    shafts.frustumCulled = false; shafts.renderOrder = 8; scene.add(shafts);

    // Schwebteilchen
    const N = 900, pos = new Float32Array(N * 3); for (let i = 0; i < pos.length; i++) pos[i] = r();
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const snow = A.snow = new THREE.Points(pg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: own({ uGlowP: { value: 0 }, uPx: { value: 1 } }),
      vertexShader: `uniform float uTime,uPx,uDay,uLamp; uniform vec3 uLampDir,uLampPos; uniform float uGlowP; varying float vA; varying vec3 vC;
        void main(){ float L=26.; vec3 s=position*L; s+=vec3(sin(uTime*.12+position.y*30.)*.8,-uTime*(.05+position.x*.12),cos(uTime*.1+position.x*30.)*.8);
          vec3 b=mod(s-cameraPosition+L*.5,L)-L*.5; vec3 w=b+cameraPosition; float d=length(b);
          float tw=pow(.5+.5*sin(uTime*(.6+position.z)+position.x*60.),6.); float g=step(.72,position.z)*uGlowP*tw;
          float la=uLamp*smoothstep(.86,.98,dot(normalize(w-uLampPos),uLampDir))/(1.+d*d*.03);
          vA=(1.-smoothstep(L*.3,L*.5,d))*smoothstep(.3,1.2,d)*step(w.y,-.1); 
          vC=vec3(.6,.85,.85)*(.03+.17*uDay*exp(w.y*.028)+la*.8)+vec3(.05,.75,.85)*g*1.6;
          vec4 v=viewMatrix*vec4(w,1.); gl_Position=projectionMatrix*v; gl_PointSize=uPx*(1.6+position.y*2.6+g*5.)*9./max(-v.z,.6); }`,
      fragmentShader: 'varying float vA; varying vec3 vC; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vC*vA*smoothstep(1.,.1,d),1.); }'
    }));
    snow.frustumCulled = false; snow.renderOrder = 9; scene.add(snow);

    // Blasen (Vorrat, auf der CPU bewegt)
    const B = A.B = { n: 260, i: 0, p: new Float32Array(260 * 3), s: new Float32Array(260), v: new Float32Array(260), w: new Float32Array(260) };
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(B.p, 3)); bg.setAttribute('sz', new THREE.BufferAttribute(B.s, 1));
    const bub = A.bub = new THREE.Points(bg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: own({ uPx: { value: 1 } }),
      vertexShader: 'attribute float sz; uniform float uPx; varying vec3 vP; void main(){ vP=position; vec4 v=viewMatrix*vec4(position,1.); gl_Position=projectionMatrix*v; gl_PointSize=min(uPx*sz*900./max(-v.z,.25),uPx*90.); }',
      fragmentShader: TS.COMMON + `varying vec3 vP; void main(){ vec2 q=gl_PointCoord*2.-1.; float r=length(q); if(r>1.)discard; vec3 E=normalize(vP-cameraPosition);
        float ring=smoothstep(.55,.95,r)*smoothstep(1.,.93,r); float hi=smoothstep(.32,.0,length(q-vec2(-.35,-.42)))+.35*smoothstep(.2,.0,length(q-vec2(.4,.45)));
        vec3 c=fogColor(vec3(0.,1.,0.))*1.4+uSunCol*absorb(max(-vP.y,0.))*.25+vec3(.6,.75,.75)*uLamp*.35/(1.+.1*dot(vP-cameraPosition,vP-cameraPosition));
        float d=distance(vP,cameraPosition); gl_FragColor=vec4(fin(c*(ring+hi*1.6)+.02),(ring*.7+hi*.9+.06)*exp(-d*uFogD*1.2)); }`
    }));
    bub.frustumCulled = false; bub.renderOrder = 10; scene.add(bub);

    // Weiche Leuchtpunkte für Tiere, Kristalle, Lampen
    const M = 420, gl = A.gl = { n: 0, M, p: new Float32Array(M * 3), c: new Float32Array(M * 3), s: new Float32Array(M) };
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.BufferAttribute(gl.p, 3)); gg.setAttribute('col', new THREE.BufferAttribute(gl.c, 3)); gg.setAttribute('sz', new THREE.BufferAttribute(gl.s, 1));
    const glow = A.glow = new THREE.Points(gg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: own({ uPx: { value: 1 } }),
      vertexShader: 'attribute vec3 col; attribute float sz; uniform float uPx,uFogD; varying vec3 vC; void main(){ vec4 v=viewMatrix*vec4(position,1.); float d=length(v.xyz); vC=col*exp(-pow(d*uFogD*.8,1.2)); gl_Position=projectionMatrix*v; gl_PointSize=min(uPx*sz*620./max(-v.z,.3),uPx*260.); }',
      fragmentShader: 'varying vec3 vC; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=max(1.-d,0.); gl_FragColor=vec4(vC*(a*a*.75+pow(a,7.)*.9),1.); }'
    }));
    glow.frustumCulled = false; glow.renderOrder = 11; scene.add(glow);
  };

  A.bubble = (x, y, z, s, v = 1) => { const B = A.B, i = B.i = (B.i + 1) % B.n; B.p[i * 3] = x; B.p[i * 3 + 1] = y; B.p[i * 3 + 2] = z; B.s[i] = s; B.v[i] = v * (.7 + Math.random() * .6); B.w[i] = Math.random() * 6; };
  A.addGlow = (x, y, z, c, s, k = 1) => { const g = A.gl; if (g.n >= g.M) return; const i = g.n++; g.p[i * 3] = x; g.p[i * 3 + 1] = y; g.p[i * 3 + 2] = z; g.c[i * 3] = c[0] * k; g.c[i * 3 + 1] = c[1] * k; g.c[i * 3 + 2] = c[2] * k; g.s[i] = s; };
  A.flushGlow = () => { const g = A.gl, a = A.glow.geometry; a.setDrawRange(0, g.n); a.attributes.position.needsUpdate = a.attributes.col.needsUpdate = a.attributes.sz.needsUpdate = true; g.n = 0; };

  const REEF = [[.014, .235, .36], [.09, .56, .66], [.006, .12, .20]].map(c => c), KELP = [[.045, .27, .20], [.26, .60, .36], [.010, .085, .075]], DEEP = [[.008, .060, .105], [.03, .17, .25], [.0012, .009, .02]];
  const w = [0, 0, 0], sm = { z: [1, 0, 0], c: 0 }, CAVE = [[.030, .014, .062], [.030, .017, .060], [.012, .006, .030]], out = [1, 0, 0, 0];
  // Der helle Teil des Tages dauert länger als die Nacht
  const ang = A.ang = t => { const p = (t / DAY) % 1; return p < .66 ? p / .66 * Math.PI : Math.PI + (p - .66) / .34 * Math.PI; };
  A.sunInfo = t => { const h = ang(t), e = Math.sin(h); return { e, day: smooth(-.12, .35, e) }; };
  // Farben, Nebel und Sonne aus Tiefe, Zone und Uhrzeit
  A.update = (cam, time, dt, inside, px) => {
    const { e, day } = A.sunInfo(time), dep = Math.max(0, -cam.y), h = ang(time);
    TS.world.zones(cam.x, cam.z, w); for (let i = 0; i < 3; i++) sm.z[i] = damp(sm.z[i], w[i], 1.2, dt);
    const night = 1 - day, up = e > -.05;
    U.uDay.value = day; U.uTime.value += dt;
    // nachts übernimmt der Mond aus fast derselben Richtung
    if (up) U.uSunDir.value.set(Math.cos(h) * .62, Math.max(.42, e), .34).normalize(); else U.uSunDir.value.set(-.35, .85, .3).normalize();
    const low = smooth(.55, .05, e) * day, L = lerp(.045, 1, day);
    U.uSunCol.value.setRGB(lerp(.35, 2.05, day) * L * lerp(1, 1.15, low), lerp(.55, 1.9, day) * L * lerp(1, .78, low), lerp(.95, 1.65, day) * L * lerp(1, .55, low));
    U.uAmb.value.setRGB(.30 * L, .42 * L, .50 * L);
    const at = [Math.exp(-.03 * dep), Math.exp(-.012 * dep), Math.exp(-.0085 * dep)], ex = Math.exp(-dep * dep / 5200), mul = lerp(.05, 1, day);
    const mix = k => [0, 1, 2].map(i => (REEF[k][i] * sm.z[0] + KELP[k][i] * sm.z[1] + DEEP[k][i] * sm.z[2]) * at[i] * ex * mul);
    const a = mix(0), b = mix(1), c = mix(2); a[2] += .0125 * (1 - ex) + night * .004; a[1] += .0055 * (1 - ex) + night * .0018; b[1] += .006 * (1 - ex); b[2] += .014 * (1 - ex);
    const cv = sm.c = damp(sm.c, TS.world.cave.inside(cam), 1.6, dt); if (cv > .002) [a, b, c].forEach((q, i) => { for (let k = 0; k < 3; k++) q[k] = lerp(q[k], CAVE[i][k], cv); }); U.uWarm.value.set(.030 * cv, .018 * cv, .050 * cv);
    U.uFogCol.value.setRGB(...a); U.uFogTop.value.setRGB(...b); U.uFogLow.value.setRGB(...c);
    const g = ex * mul * (1 - sm.z[1] * .25); U.uFogSun.value.setRGB(.55 * at[0] * g, .85 * at[1] * g, .78 * at[2] * g);
    const air = cam.y > .02 && !inside; U.uAir.value = air ? 1 : 0;
    U.uFogD.value = air ? .0022 : (.0150 * sm.z[0] + .023 * sm.z[1] + .021 * sm.z[2]) * lerp(lerp(1.18, 1, day), .92, cv);
    U.uSkyA.value.setRGB(lerp(.012, .62, day) + low * .35, lerp(.02, .80, day) - low * .12, lerp(.045, .95, day) - low * .4); U.uSkyB.value.setRGB(lerp(.003, .10, day), lerp(.006, .33, day), lerp(.02, .75, day));
    U.uExpo.value = damp(U.uExpo.value, inside ? 1.05 : 1 + sm.z[2] * smooth(40, 100, dep) * .5 + night * .45 * (1 - cv), 2, dt);
    A.surf.visible = dep < 95; A.shafts.visible = dep < 62 && !air; A.shafts.material.uniforms.uStr.value = (day * .95 + .16) * smooth(62, 25, dep) * (inside ? .55 : 1);
    A.snow.visible = !inside && !air; A.snow.material.uniforms.uGlowP.value = Math.max(night * smooth(80, 10, dep) * .9, smooth(50, 90, dep) * .55); A.cave = cv;
    A.snow.material.uniforms.uPx.value = A.bub.material.uniforms.uPx.value = A.glow.material.uniforms.uPx.value = px;
    // Blasen steigen und taumeln
    const B = A.B; for (let i = 0; i < B.n; i++) { if (B.s[i] <= 0) continue; const j = i * 3; B.w[i] += dt * 5; B.p[j] += Math.sin(B.w[i]) * .25 * dt; B.p[j + 2] += Math.cos(B.w[i] * .8) * .25 * dt; B.p[j + 1] += B.v[i] * dt * 1.7; B.s[i] *= 1 + dt * .05; if (B.p[j + 1] > -.05) B.s[i] = 0; }
    A.bub.geometry.attributes.position.needsUpdate = A.bub.geometry.attributes.sz.needsUpdate = true;
    for (let i = 0; i < 3; i++) out[i] = sm.z[i] * (1 - cv); out[3] = cv; A.zone = out;
  };
}
