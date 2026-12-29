// shaders.js – ein gemeinsames Unterwasser-Lichtmodell für alles, was gezeichnet wird
'use strict';
{
  const { V } = TS;
  const v4 = () => new THREE.Vector4();
  // Geteilte Uniforms: einmal pro Bild gesetzt, von allen Materialien gelesen
  const U = TS.U = {
    uTime: { value: 0 }, uSunDir: { value: V(.3, .9, .2).normalize() }, uSunCol: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() },
    uFogCol: { value: new THREE.Color() }, uFogTop: { value: new THREE.Color() }, uFogLow: { value: new THREE.Color() }, uFogSun: { value: new THREE.Color() },
    uFogD: { value: .02 }, uAir: { value: 0 }, uDay: { value: 1 }, uExpo: { value: 1 },
    uLamp: { value: 0 }, uLampPos: { value: V() }, uLampDir: { value: V(0, 0, -1) }, uLampRange: { value: 1 },
    uPL: { value: [v4(), v4(), v4(), v4()] }, uPC: { value: [V(), V(), V(), V()] },
    uCaus: { value: null }, uNoise: { value: null }, uFade: { value: 90 }, uSkyA: { value: new THREE.Color() }, uSkyB: { value: new THREE.Color() }, uAlarm: { value: 0 }, uWarm: { value: V() }
  };

  const COMMON = `
  uniform float uTime,uFogD,uAir,uDay,uLamp,uLampRange,uExpo,uAlarm; uniform vec3 uWarm;
  uniform vec3 uSunDir,uSunCol,uAmb,uFogCol,uFogTop,uFogLow,uFogSun,uLampPos,uLampDir,uSkyA,uSkyB;
  uniform vec4 uPL[4]; uniform vec3 uPC[4];
  uniform sampler2D uCaus,uNoise;
  vec3 skyCol(vec3 d){
    float u=max(d.y,0.);
    vec3 c=mix(uSkyA,uSkyB,pow(u,.55));
    float s=max(dot(d,uSunDir),0.);
    c+=uSunCol*(pow(s,350.)*3.+pow(s,14.)*.18);
    vec2 q=d.xz/(d.y+.18);
    float n=texture2D(uNoise,q*.045+uTime*.0011).r*.65+texture2D(uNoise,q*.13-uTime*.0008).r*.35;
    c=mix(c,(uSkyA*.8+uSunCol*.28+.012),smoothstep(.52,.8,n)*smoothstep(.02,.3,d.y)*.7);
    vec2 sp=d.xz/(abs(d.y)+.4)*110.; float sh=fract(sin(dot(floor(sp),vec2(12.99,78.23)))*43758.5); float st=smoothstep(.986,1.,sh)*smoothstep(.2,.04,length(fract(sp)-.5));
    return c+st*max(0.,.8-uDay*2.4)*smoothstep(.05,.3,d.y);
  }
  vec3 fogColor(vec3 d){
    if(uAir>.5) return skyCol(vec3(d.x,max(d.y,.015),d.z));
    vec3 c=mix(uFogLow,uFogCol,smoothstep(-.75,.12,d.y));
    c=mix(c,uFogTop,smoothstep(.05,1.,d.y)*.85);
    float s=max(dot(d,uSunDir),0.);
    c+=uFogSun*(pow(s,5.)*.28+pow(s,36.)*.55);
    c+=vec3(.55,.8,.85)*uLamp*.011*pow(max(dot(d,uLampDir),0.),14.);
    return c;
  }
  vec3 absorb(float dep){ return exp(-vec3(.042,.0125,.0085)*dep)*exp(-dep*dep/4700.); }
  vec3 fin(vec3 c){
    c*=uExpo; c=clamp(c*(2.51*c+.03)/(c*(2.43*c+.59)+.14),0.,1.);
    c=pow(c,vec3(.4545));
    float g=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    return c+(g-.5)/255.*1.6;
  }`;
  TS.COMMON = COMMON;

  const VERT = `
  attribute vec2 aux; varying vec3 vP,vN,vC; varying vec2 vA; varying vec3 vL;
  uniform float uTime,uFade;
  #ifdef FISH
  attribute vec4 iF;
  #endif
  #ifdef CAVE
  attribute vec3 bake; varying vec3 vB;
  #endif
  void main(){
    vec3 p=position,n=normal; vA=aux; vC=color; vL=position;
    #ifdef CAVE
      vB=bake;
    #endif
    #ifdef FISH
      float ph=iF.x,am=iF.y; vA.x*=iF.z;
      #if FISH==0
        float k=.12+.88*pow(clamp(.5-p.z,0.,1.),1.6);
        p.x+=sin(ph+p.z*5.)*am*k; n.z+=cos(ph+p.z*5.)*am*k*2.5*n.x*-1.;
      #elif FISH==1
        float wx=abs(p.x); p.y+=sin(ph-wx*5.-p.z*1.5)*wx*wx*am*2.4+wx*wx*.25*am; p.x*=1.-.12*am*abs(sin(ph));
      #elif FISH==2
        float pu=sin(ph+p.y*2.6); float lo=clamp(-p.y,0.,2.);
        p.xz*=1.+pu*am*(.35+lo*.25); p.y+=pu*am*.18; p.x+=sin(ph*.5+p.y*2.)*lo*.12; p.z+=cos(ph*.43+p.y*1.7)*lo*.12;
      #elif FISH==3
        p.x+=sin(ph+p.z*13.)*am*(.35+.65*clamp(.6-p.z,0.,1.)); p.y+=cos(ph*.7+p.z*8.)*am*.45;
      #elif FISH==4
        float fl=max(abs(p.x)-.27,0.); p.y+=sin(ph-fl*2.+p.z*2.)*fl*am*2.2;
      #elif FISH==5
        float kk=.1+.9*pow(clamp(.5-p.z,0.,1.),1.4);
        p.y+=sin(ph+p.z*4.2)*am*kk; float ff=max(abs(p.x)-.075,0.); p.y+=sin(ph*1.7+p.z*9.)*ff*.9;
      #elif FISH==6
        float lg=max(abs(p.x)-.17,0.); p.y+=max(sin(ph*2.+p.z*24.+step(0.,p.x)*3.1),0.)*lg*am*1.5;
      #endif
      vC=mix(vC,vC*vec3(1.35,.7,.5),iF.w);
    #endif
    mat4 M=modelMatrix;
    #ifdef USE_INSTANCING
      M=modelMatrix*instanceMatrix;
    #endif
    #ifdef USE_INSTANCING_COLOR
      vC*=instanceColor;
    #endif
    vec4 w=M*vec4(p,1.);
    #ifdef SWAY
      vec3 o=M[3].xyz; float f=1.-smoothstep(uFade*.8,uFade,distance(o.xz,cameraPosition.xz));
      w.xyz=mix(o,w.xyz,f);
      float s=aux.y*length(M[1].xyz);
      w.x+=(sin(uTime*.8+o.x*.31+o.z*.17+w.y*.22)+.35*sin(uTime*1.9+w.y*.8+o.z))*s;
      w.z+=(cos(uTime*.67+o.z*.27+w.y*.19)*.7)*s;
      vec3 dv=w.xyz-cameraPosition; float q=(1.-smoothstep(.3,2.1,length(dv)))*min(s*2.,1.);
      w.xz+=normalize(dv.xz+.001)*q*.9;
    #endif
    vN=normalize(mat3(M)*n); vP=w.xyz;
    gl_Position=projectionMatrix*viewMatrix*w;
  }`;

  const FRAG = COMMON + `
  varying vec3 vP,vN,vC; varying vec2 vA; varying vec3 vL;
  uniform float uPower,uAlpha; uniform vec3 uTint;
  #ifdef CAVE
  varying vec3 vB;
  #endif
  float caustic(vec3 P){
    vec2 q=P.xz-uSunDir.xz/uSunDir.y*P.y;
    float a=texture2D(uCaus,q*.105+vec2(uTime*.021,uTime*.013)).r, b=texture2D(uCaus,q*.083-vec2(uTime*.017,-uTime*.019)+.37).r;
    return min(a,b);
  }
  void main(){
    vec3 N=normalize(vN);
    vec3 E=vP-cameraPosition; float dist=length(E); E/=dist;
    #ifdef HULL
      if(dot(N,E)>0.) N=-N;
    #else
      if(!gl_FrontFacing) N=-N;
    #endif
    vec3 alb=vC; float emi=vA.x; float gloss=GLOSS;
    float dep=max(-vP.y,0.);
    #ifdef TERRAIN
      vec3 bl=abs(N); float steep=1.-N.y;
      vec2 uvA=bl.y>.62?vP.xz:(bl.x>bl.z?vP.zy:vP.xy);
      vec4 n1=texture2D(uNoise,uvA*.043), n2=texture2D(uNoise,uvA*.31);
      float r=n1.r*.55+n2.g*.45;
      alb*=.62+.76*r;
      float sandy=smoothstep(.86,.97,N.y)*(1.-vA.y);
      float rip=sin(dot(vP.xz,vec2(1.9,3.1))+n1.r*9.);
      N=normalize(N+vec3(.10,0.,.16)*cos(dot(vP.xz,vec2(1.9,3.1))+n1.r*9.)*sandy*exp(-dist*.05)+vec3(n2.r-.5,0.,n2.g-.5)*.55*(1.-sandy*.8));
      alb*=1.+rip*.05*sandy;
      float ve=pow(smoothstep(.05,.0,abs(n1.r-.5)),1.6)*(.25+.75*smoothstep(.35,.75,n2.r))*smoothstep(.3,.6,n2.g);
      emi=0.; vec3 glowC=vec3(0.);
      #ifdef CAVE
        glowC=(vB*.55+vec3(.10,.03,.16))*ve*vA.x*1.6*(.6+.4*sin(uTime*.6+vP.x*.2+vP.y*.17));
      #else
      if(vA.x>.01) glowC=vec3(.02,.5,.6)*ve*vA.x*(.55+.45*sin(uTime*.5+vP.x*.12+vP.z*.09));
      #endif
    #endif
    vec3 at=absorb(dep), col;
    float nl=dot(N,uSunDir);
    #ifdef LEAF
      float dif=max(nl,0.)*.55+max(-nl,0.)*.5+.25; float bk=pow(max(dot(E,uSunDir),0.),4.);
      dif+=bk*1.3;
    #else
      float dif=max(nl*.82+.18,0.);
    #endif
    #ifdef HULL
      float ins=step(.5,vA.y);
    #else
      const float ins=0.;
    #endif
    float cs=0.;
    if(ins<.5) cs=caustic(vP)*exp(-dep*.036)*smoothstep(-.3,.6,N.y);
    vec3 sun=uSunCol*at*dif*(.72+cs*3.4);
    vec3 am=uAmb*at*(.62+.38*N.y)+vec3(.0025,.0070,.0110);
    if(uAir>.5&&vP.y>0.){ sun=uSunCol*dif; am=uAmb*(.6+.4*N.y); }
    am+=uWarm*(.65+.35*N.y);
    #ifdef CAVE
      am+=vB*(.86+.14*sin(uTime*.7+vP.x*.1))+vec3(.030,.018,.050)*(.7+.3*N.y);
    #endif
    #ifdef HULL
      if(ins>.5){ sun*=.10; am=am*.3+vec3(.62,.60,.55)*(.55+.25*N.y+.2*abs(N.x))*uPower*.62+vec3(.012,.016,.02)+vec3(.62,.05,.02)*uAlarm*(.35+.35*sin(uTime*5.5))*(.6+.4*N.y); }
    #endif
    col=alb*(sun+am);
    vec3 H; float sp=0.;
    if(gloss>.01&&ins<.5){ H=normalize(uSunDir-E); sp=pow(max(dot(N,H),0.),38.)*gloss; col+=uSunCol*at*sp*(1.+cs*4.); float fr=pow(1.-max(dot(N,-E),0.),3.); col+=fogColor(reflect(E,N))*fr*gloss*.55; }
    // Helmlampe
    if(uLamp>.001){
      vec3 L=uLampPos-vP; float d=length(L); L/=d;
      float cone=smoothstep(.80,.965,dot(-L,uLampDir));
      float f=uLamp*cone*uLampRange/(1.+d*d*.011/uLampRange)*exp(-d*.026);
      float ld=max(dot(N,L),0.)*.85+.15;
      vec3 lc=vec3(1.,.95,.84)*exp(-vec3(.022,.006,.004)*d);
      col+=alb*lc*ld*f*1.55*(1.-ins*.75);
      if(gloss>.01) col+=lc*pow(max(dot(N,normalize(L-E)),0.),30.)*gloss*f*.8*(1.-ins*.6);
    }
    for(int i=0;i<4;i++){
      vec3 L=uPL[i].xyz-vP; float d=length(L); float f=max(1.-d/uPL[i].w,0.); f*=f;
      col+=alb*uPC[i]*f*(max(dot(N,L/max(d,.01)),0.)*.8+.2)*(1.-ins*.7);
    }
    #ifdef HULL
      col+=vC*emi*(ins>.5?uPower*1.15+.05:.25+uPower);
    #else
      col+=vC*emi;
    #endif
    #ifdef TERRAIN
      col+=glowC;
    #endif
    #ifdef GHOST
      float gr=pow(1.-abs(dot(N,-E)),1.5);
      gl_FragColor=vec4(fin(uTint*(.35+gr*1.5+.25*step(.9,fract(vP.y*2.-uTime*.8)))),.42+gr*.4); return;
    #endif
    float fg=1.-exp(-pow(dist*uFogD,1.3));
    col=mix(col,fogColor(E),fg);
    gl_FragColor=vec4(fin(col),uAlpha);
  }`;

  TS.mat = (def = {}, opt = {}) => {
    const d = { GLOSS: (opt.gloss || 0).toFixed(3), ...def };
    return new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, defines: d, vertexColors: true,
      uniforms: { ...U, uPower: { value: 1 }, uAlpha: { value: 1 }, uTint: { value: new THREE.Color(1, .3, .05) }, ...opt.uniforms },
      side: opt.side === undefined ? THREE.FrontSide : opt.side, transparent: !!opt.transparent, depthWrite: opt.depthWrite !== false
    });
  };

  // Fensterglas: nur Spiegelung und Glanz
  TS.glassMat = () => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...U },
    vertexShader: `varying vec3 vP,vN; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vN=mat3(modelMatrix)*normal; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: COMMON + `varying vec3 vP,vN; void main(){
      vec3 N=normalize(vN),E=normalize(vP-cameraPosition); if(dot(N,E)>0.)N=-N;
      float fr=pow(1.-max(dot(N,-E),0.),3.2); vec3 R=reflect(E,N); vec3 c=fogColor(R)*1.15+uSunCol*pow(max(dot(R,uSunDir),0.),60.)*absorb(max(-vP.y,0.))*2.;
      gl_FragColor=vec4(fin(c),.05+fr*.6); }`
  });

  /* ---------- Texturen, beim Start berechnet ---------- */
  TS.makeTextures = () => {
    const S = 256, mk = (data) => { const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; };
    // Kaustik: Zellränder eines kachelbaren Voronoi-Musters, leicht verwirbelt
    const G = 7, r = TS.rng(99), px = [], a = new Uint8Array(S * S * 4);
    for (let i = 0; i < G * G; i++) px.push(r(), r());
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const w = Math.PI * 2 / S; let u = x / S * G + .22 * Math.sin(y * w * 2) + .12 * Math.sin(y * w * 5 + x * w * 2), v = y / S * G + .22 * Math.cos(x * w * 2) + .12 * Math.sin(x * w * 4);
      const iu = Math.floor(u), iv = Math.floor(v); let f1 = 9, f2 = 9;
      for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
        const cx = ((iu + i) % G + G) % G, cy = ((iv + j) % G + G) % G, k = (cy * G + cx) * 2;
        const d = Math.hypot(iu + i + px[k] - u, iv + j + px[k + 1] - v);
        if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
      }
      const e = f2 - f1, c = Math.pow(1 - TS.clamp(e / .42), 2.2) * .85 + Math.pow(1 - TS.clamp(e / .9), 2) * .28, o = (y * S + x) * 4;
      a[o] = a[o + 1] = a[o + 2] = Math.min(255, c * 255); a[o + 3] = 255;
    }
    U.uCaus.value = mk(a);
    // Kachelbares Wertrauschen, R grob, G fein
    const layer = (n, seed) => { const q = TS.rng(seed), g = Array.from({ length: n * n }, q); return (x, y) => { const fx = x / S * n, fy = y / S * n, i = Math.floor(fx), j = Math.floor(fy); let u = fx - i, v = fy - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const at = (a, b) => g[(b % n) * n + a % n]; return TS.lerp(TS.lerp(at(i, j), at(i + 1, j), u), TS.lerp(at(i, j + 1), at(i + 1, j + 1), u), v); }; };
    const L = [8, 16, 32, 64, 128].map((n, i) => layer(n, 40 + i)), b = new Uint8Array(S * S * 4);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const o = (y * S + x) * 4, q = L.map(f => f(x, y));
      b[o] = 255 * TS.clamp((q[0] * .45 + q[1] * .28 + q[2] * .15 + q[3] * .08 + q[4] * .04 - .5) * 1.5 + .5);
      b[o + 1] = 255 * TS.clamp((q[1] * .15 + q[2] * .25 + q[3] * .3 + q[4] * .3 - .5) * 1.6 + .5); b[o + 2] = 0; b[o + 3] = 255;
    }
    U.uNoise.value = mk(b);
  };
}
