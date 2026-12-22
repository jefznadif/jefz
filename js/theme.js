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
  vec2 off=vec2(0); float inside=0., edge=0., light=0.;
  for(int i=0;i<${N};i++){
    if(i>=count) break;
    vec2 h=box[i].zw*.5, d=p-box[i].xy-h;
    float r=min(rad[i],min(h.x,h.y));
    vec2 c=abs(d)-h+r;
    float s=length(max(c,0.))+min(max(c.x,c.y),0.)-r;
    if(s<0.){
      float bevel=min(26.,min(h.x,h.y));
      float e=1.-clamp(-s/bevel,0.,1.);
      vec2 n=(c.x>0.&&c.y>0.)?normalize(c):(c.x>c.y?vec2(1,0):vec2(0,1));
      n*=sign(d+.001);
      off=-n*e*e*e*46.-d*.07; edge=e; inside=1.;
      light=pow(e,5.)*(.25+.75*abs(dot(n,normalize(vec2(-.5,-.85)))));
    }
  }
  vec3 col;
  if(inside>0.){
    col=vec3(wave(p+off*1.12).r, wave(p+off).g, wave(p+off*.88).b);
    col=col*(.82-.12*edge)+light*.45;
  } else col=wave(p)*.9;
  gl_FragColor=vec4(col,1);
}`;

  const SCALE = 2; // 1 piksel canvas = 2px CSS, biar ringan
  function setup() {
    if (!gl) return false;
    const prog = gl.createProgram();
    for (const [type, src] of [
      [gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}'],
      [gl.FRAGMENT_SHADER, FS.replace('SCALE;', SCALE.toFixed(2) + ';')]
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
  const LOW = '.account-card'; // yang ikut scroll jangan di sini (bergetar)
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
      radii[i] = radiusCache.get(el);
    });
    return all.length;
  }

  // Refraksi bubble: dirender di posisi layarnya, lalu disalin ke kanvas milik bubble,
  // jadi bingkai kaca ikut scroll bersama teks (tidak bergetar).
  const one = new Float32Array(N * 4), oneRad = new Float32Array(N);
  function bubbles(w, ht) {
    const list = [];
    for (const el of document.querySelectorAll('.bubble')) {
      const r = el.getBoundingClientRect();
      if (r.width && r.bottom > 0 && r.top < innerHeight) list.push([el, r]);
    }
    gl.enable(gl.SCISSOR_TEST);
    gl.uniform1i(U('count'), 1);
    const jobs = list.map(([el, r]) => {
      const x = Math.max(0, Math.floor(r.left / SCALE)), y = Math.max(0, Math.floor(r.top / SCALE));
      const x2 = Math.min(w, Math.ceil(r.right / SCALE)), y2 = Math.min(ht, Math.ceil(r.bottom / SCALE));
      if (!radiusCache.has(el)) radiusCache.set(el, parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0);
      one.set([r.left, r.top, r.width, r.height]); oneRad[0] = radiusCache.get(el);
      gl.uniform4fv(U('box'), one); gl.uniform1fv(U('rad'), oneRad);
      gl.scissor(x, ht - y2, Math.max(0, x2 - x), Math.max(0, y2 - y));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return { el, r, x, y, sw: x2 - x, sh: y2 - y };
    });
    gl.disable(gl.SCISSOR_TEST);
    for (const { el, r, x, y, sw, sh } of jobs) {
      if (sw <= 0 || sh <= 0) continue;
      let c = el.querySelector(':scope > canvas.glass');
      if (!c) { c = document.createElement('canvas'); c.className = 'glass'; el.prepend(c); }
      const cw = Math.ceil(r.width / SCALE), ch = Math.ceil(r.height / SCALE);
      if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }
      const g = c.getContext('2d');
      g.drawImage(cv, x, y, sw, sh, x - r.left / SCALE, y - r.top / SCALE, sw, sh);
      g.fillStyle = el.closest('.mine') ? 'rgba(255,255,255,.10)' : 'rgba(0,0,0,.34)';
      g.fillRect(0, 0, cw, ch);
    }
  }

  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let lastDraw = 0, lastKey = '';
  function frame(now) {
    requestAnimationFrame(frame);
    const h = hue(now);
    if (now - lastCss > 1500) { lastCss = now; document.querySelectorAll('.topbar,.chat-bar,.bottom-nav,.notes-fab-wrap,.gallery-fab-wrap,.login-wrap').forEach(el => el.style.setProperty('--h', h.toFixed(0))); }
    if (!ok) return;
    const count = collect();
    const key = count + ':' + boxes.subarray(0, count * 4).join();
    if (key === lastKey && now - lastDraw < (still ? 1000 : 0)) return; // setiap frame agar mulus
    lastKey = key; lastDraw = now;
    const w = Math.ceil(innerWidth / SCALE), ht = Math.ceil(innerHeight / SCALE);
    if (cv.width !== w || cv.height !== ht) { cv.width = w; cv.height = ht; gl.viewport(0, 0, w, ht); }
    gl.uniform2f(U('res'), innerWidth, ht * SCALE);
    gl.uniform1f(U('time'), still ? 0 : now / 1000);
    gl.uniform1f(U('hue'), h);
    bubbles(w, ht);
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
