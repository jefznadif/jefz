// Latar gelombang + refraksi kaca (WebGL), dan accent yang bergeser acak.
(() => {
  const root = document.documentElement;
  const N = 24, DURATION = 30000;
  let from = Math.random() * 360, to = from + 90, start = performance.now(), lastCss = -1e9;

  function hue(now) {
    if (now - start >= DURATION) {
      from = to; start = now;
      to = from + (60 + Math.random() * 120) * (Math.random() < .5 ? -1 : 1);
    }
    const t = (now - start) / DURATION;
    return (((from + (to - from) * t * t * (3 - 2 * t)) % 360) + 360) % 360;
  }

  root.style.setProperty('--h', from.toFixed(0)); // sekali saja
  const cv = document.createElement('canvas');
  cv.id = 'liquid';
  const bg = document.getElementById('globalBg');
  bg ? bg.after(cv) : document.body.prepend(cv);
  const gl = cv.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });

  let U, ok = false;
  const FS = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 res; uniform float time, hue; uniform vec4 box[${N}]; uniform float rad[${N}]; uniform int count;
vec3 pal(float s, float v){ vec3 k=clamp(abs(mod(hue/60.+vec3(0,4,2),6.)-3.)-1.,0.,1.); return v*mix(vec3(1),k,s); }
vec3 wave(vec2 p){
  vec2 q=p/300.;
  q+=.28*vec2(sin(q.y*2.1+time*.55)+.5*sin(q.y*4.3-time*.4), sin(q.x*2.4-time*.45));
  float a=(q.x*.85+q.y*.5)*8.+sin(q.y*2.7+q.x+time*.6)*1.4-time*.5;
  float r=pow(.5+.5*sin(a),2.2);
  float glow=.5+.5*sin(q.x*1.7-q.y*1.1+time*.3);
  return pal(.88, .05+r*(.18+.62*glow)) + pow(r,6.)*glow*.12;
}
void main(){
  vec2 p=gl_FragCoord.xy*SCALE; p.y=res.y-p.y;
  vec2 off=vec2(0); float inside=0., edge=0., light=0.; vec2 lens=vec2(0); float ring=0.;
  for(int i=0;i<${N};i++){
    if(i>=count) break;
    vec2 h=box[i].zw*.5, d=p-box[i].xy-h;
    float big=step(rad[i],-.5);   // radius negatif = kaca tebal (countdown)
    float r=min(abs(rad[i]),min(h.x,h.y));
    vec2 c=abs(d)-h+r;
    float s=length(max(c,0.))+min(max(c.x,c.y),0.)-r;
    float cov=clamp(.5-s/PXW,0.,1.);
    if(cov>0.){
      float bevel=min(26.,min(h.x,h.y));
      float e=1.-clamp(-s/bevel,0.,1.);
      vec2 n=(c.x>0.&&c.y>0.)?normalize(c):(c.x>c.y?vec2(1,0):vec2(0,1));
      n*=sign(d+.001);
      off=-n*e*e*e*46.-d*.07; edge=e; inside=cov;
      light=pow(e,5.)*(.25+.75*abs(dot(n,normalize(vec2(-.5,-.85)))));
      if(big>.5){
        // bengkokan lebar sampai ke tengah kartu, seperti lensa cair
        float w=1.-clamp(-s/min(h.x,h.y),0.,1.);
        vec2 q=d/h; vec2 m=q*q*q*q*q; m/=max(length(m),.001);   // arah tepi yang halus
        lens=d*1.3;   // garis warna lebih rapat di dalam kaca, lengkungannya jadi kelihatan
        vec2 swirl=vec2(sin(d.y/48.+time*.8), sin(d.x/70.-time*.6));
        off=-m*w*w*120.-d*.2+swirl*(30.+18.*w);
        light=pow(e,5.)*(.25+.75*abs(dot(m,normalize(vec2(-.5,-.85)))));
        // cincin warna yang meliuk mengikuti bentuk kartu
        ring=pow(.5+.5*sin(w*15.+sin(d.x/48.+time*.7)*2.2+sin(d.y/27.-time*.5)*1.4),3.)*(.2+.8*w);
      }
    }
  }
  vec3 col;
  if(inside>0.){
    vec2 s=p+lens;
    col=vec3(wave(s+off*1.14).r, wave(s+off).g, wave(s+off*.86).b);
    if(lens!=vec2(0)) col=col*1.1+pal(.85,.16)+ring*pal(.75,.45);
    col=mix(wave(p)*.9, col*(.9-.12*edge)+light*.45, inside);
  } else col=wave(p)*.9;
  gl_FragColor=vec4(col,1);
}`;

  const SCALE = 1.25; // 1 piksel canvas = 1.25px CSS; naikkan kalau HP terasa berat
  function setup() {
    if (!gl) return false;
    const prog = gl.createProgram();
    for (const [type, src] of [
      [gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}'],
      [gl.FRAGMENT_SHADER, FS.replace('SCALE;', SCALE.toFixed(2) + ';').replace('PXW', SCALE.toFixed(2))]
    ]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(s)); return false; }
      gl.attachShader(prog, s);
    }
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,3,-1,-1,3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    U = n => gl.getUniformLocation(prog, n);
    return true;
  }
  ok = setup();
  if (ok) document.body.classList.add('gl'); else cv.remove();

  // Elemen kaca; yang menimpa (bar) ditaruh terakhir.
  const LOW = '.account-card,.notes-countdown-banner'; // yang ikut scroll jangan di sini (bergetar)
  const TOP = '.reply-banner,.chat-bar,.topbar,.bottom-nav';
  const boxes = new Float32Array(N * 4), radii = new Float32Array(N), radiusCache = new WeakMap();
  function collect() {
    const pick = sel => [...document.querySelectorAll(sel)].map(el => [el, el.getBoundingClientRect()])
      .filter(([, r]) => r.width && r.height && r.bottom > 0 && r.top < innerHeight);
    const top = pick(TOP);
    const all = pick(LOW).slice(-(N - top.length)).concat(top);
    all.forEach(([el, r], i) => {
      if (!radiusCache.has(el)) radiusCache.set(el, parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0);
      boxes.set([r.left, r.top, r.width, r.height], i * 4);
      radii[i] = el.matches('.notes-countdown-banner') ? -radiusCache.get(el) : radiusCache.get(el);
    });
    return all.length;
  }

  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let lastDraw = 0, lastKey = '';
  function frame(now) {
    requestAnimationFrame(frame);
    const h = hue(now);
    if (now - lastCss > 1500) { lastCss = now; document.querySelectorAll('.topbar,.chat-bar,.bottom-nav,.notes-fab-wrap,.gallery-fab-wrap,.login-wrap,.modal-overlay,.notes-countdown-banner').forEach(el => el.style.setProperty('--h', h.toFixed(0))); }
    if (!ok) return;
    const count = collect();
    const key = count + ':' + boxes.subarray(0, count * 4).join();
    if (key === lastKey && now - lastDraw < (still ? 1000 : document.querySelector('.modal-overlay.show') ? 66 : 0)) return; // setiap frame agar mulus
    lastKey = key; lastDraw = now;
    const w = Math.ceil(innerWidth / SCALE), ht = Math.ceil(innerHeight / SCALE);
    if (cv.width !== w || cv.height !== ht) { cv.width = w; cv.height = ht; gl.viewport(0, 0, w, ht); }
    gl.uniform2f(U('res'), innerWidth, ht * SCALE);
    gl.uniform1f(U('time'), still ? 0 : now / 3000);
    gl.uniform1f(U('hue'), h);
    gl.uniform1i(U('count'), count);
    gl.uniform4fv(U('box'), boxes);
    gl.uniform1fv(U('rad'), radii);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  requestAnimationFrame(frame);

  // Modal tumbuh dari arah tombol yang ditekan.
  document.addEventListener('click', e => {
    const { clientX: x, clientY: y } = e;
    requestAnimationFrame(() => {
      document.querySelectorAll('.modal-overlay.show .modal-box').forEach(box => {
        const r = box.getBoundingClientRect();
        box.style.transformOrigin = `${x - r.left}px ${y - r.top}px`;
      });
    });
  }, true);
})();
