// UpLevel effects (21st.dev "AI Hero Background" and "Number Ticker", rewritten without React or Three.js).
// 1. #bgfx: a hex grid of glowing dots that swells out from the middle in waves (WebGL, one draw call).
// 2. Numbers in the data cards (.k b) count up from 0 when a page opens.
// Both stop for people who ask for reduced motion. Remove the <script src="fx.js"> line to turn them off.
(function () {
  // reduced motion in the system, or the calm setting in the site (comfort.js)
  function still() { return CF.still(); }

  // ---------- moving dots
  function dots() {
    var cv = document.createElement('canvas');
    cv.id = 'bgfx';
    cv.setAttribute('aria-hidden', 'true');
    document.body.appendChild(cv);
    var gl = cv.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: false });
    if (!gl) { cv.remove(); return; }
    var small = Math.min(screen.width, screen.height) < 700 || (navigator.hardwareConcurrency || 4) <= 2;
    var N = small ? 60 : 120, SP = 0.6, JIT = 0.3;
    // hex grid, centred, each dot moved a little at random
    var pts = new Float32Array(N * N * 2), n = 0;
    for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) {
      var x = (c - N / 2 + (r % 2) * 0.5) * SP, y = (r - N / 2) * SP * 0.866;
      pts[n++] = x + (Math.random() - 0.5) * SP * JIT;
      pts[n++] = y + (Math.random() - 0.5) * SP * JIT;
    }
    var vs = 'attribute vec2 p;uniform float t,asp,px;varying float lit,hue;const float PI=3.14159265;' +
      'void main(){float a=atan(p.y,p.x);float d=length(p)+0.5*cos(a*8.)*0.75;' +
      'float ld=mix(0.05,0.2,min(1.,d/70.));float tt=t*0.5-d*0.035;' +
      'float w=sin(2.*PI*tt*0.3);float k=1.+(2.*0.75/PI)*atan(w/ld);' +
      'vec2 q=p*k;gl_Position=vec4(q.x/(5.*asp),q.y/5.,0.,1.);' +
      'lit=0.35+0.65*smoothstep(0.,1.,abs(w));hue=fract(d/22.-t*0.02);gl_PointSize=max(2.,0.03*2.*px*4.);}';
    var fs = 'precision mediump float;varying float lit,hue;' +
      'void main(){float r=length(gl_PointCoord-0.5)*2.;if(r>1.)discard;' +
      'float core=smoothstep(0.3,0.15,r);float glow=pow(1.-r,2.)*0.55;' +
      'vec3 g=vec3(0.,1.,0.62),c=vec3(0.,0.72,1.),v=vec3(0.74,0.07,1.);' +
      'vec3 col=hue<0.5?mix(g,c,hue*2.):mix(c,v,(hue-0.5)*2.);' +
      'gl_FragColor=vec4(mix(col,vec3(1.),core*0.6),(core+glow)*lit);}';
    function sh(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
    var pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { cv.remove(); return; }
    gl.useProgram(pr);
    var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, pts, gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    var uT = gl.getUniformLocation(pr, 't'), uA = gl.getUniformLocation(pr, 'asp'), uP = gl.getUniformLocation(pr, 'px');
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE); gl.clearColor(0, 0, 0, 0);
    function size() {
      var dpr = Math.min(window.devicePixelRatio || 1, 1.5), w = cv.clientWidth || innerWidth, h = cv.clientHeight || innerHeight;
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      gl.viewport(0, 0, cv.width, cv.height);
      gl.uniform1f(uA, cv.width / cv.height); gl.uniform1f(uP, cv.height / 10);
    }
    function frame(t) { gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform1f(uT, t); gl.drawArrays(gl.POINTS, 0, N * N); }
    size();
    window.addEventListener('resize', function () { size(); if (still()) frame(7); else wake(); });
    var t0 = performance.now(), on = false;
    document.addEventListener('visibilitychange', wake);
    function wake() { if (!on && !document.hidden && !still()) { on = true; requestAnimationFrame(loop); } }
    function loop(now) { if (document.hidden || still()) { on = false; return; } frame((now - t0) / 1000); requestAnimationFrame(loop); }
    frame(7); wake();
  }

  // ---------- counting numbers: the first number in the text runs from 0 to its value, the rest stays as is
  // ("7/8" counts 0..7 and keeps "/8")
  var NUM = /\d[\d,]*(?:\.\d+)?/;
  function ease(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function tick(el, delay) {
    var text = el.textContent, parts = [];
    text.replace(NUM, function (m) { var dec = (m.split('.')[1] || '').length; parts.push({ v: parseFloat(m.replace(/,/g, '')), dec: dec, group: m.indexOf(',') >= 0 }); return m; });
    if (!parts.length) return;
    function show(f) {
      var i = 0;
      el.textContent = text.replace(NUM, function () {
        var p = parts[i++], v = p.v * f;
        return v.toLocaleString('en-US', { minimumFractionDigits: p.dec, maximumFractionDigits: p.dec, useGrouping: p.group });
      });
    }
    var dur = 900, start = null;
    el.style.minWidth = el.offsetWidth + 'px';
    show(0);
    setTimeout(function () {
      requestAnimationFrame(function step(now) {
        if (!el.isConnected) return;
        if (start === null) start = now;
        var f = Math.min(1, (now - start) / dur);
        show(ease(f));
        if (f < 1) requestAnimationFrame(step); else { el.textContent = text; el.style.minWidth = ''; }
      });
    }, delay);
  }
  var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (list) {
    list.forEach(function (en) { if (!en.isIntersecting) return; io.unobserve(en.target); tick(en.target, Number(en.target.dataset.tkDelay) || 0); });
  }, { threshold: 0.3 }) : null;
  function scan() {
    document.body.classList.toggle('on-login', !!document.querySelector('.login'));
    if (still()) return;
    var cards = document.querySelectorAll('main.fx .k b:not([data-tk])');
    for (var i = 0; i < cards.length; i++) {
      var b = cards[i];
      b.setAttribute('data-tk', '1');
      b.dataset.tkDelay = String(i * 60);
      if (io) io.observe(b); else tick(b, i * 60);
    }
  }

  function start() {
    dots();
    var root = document.getElementById('root');
    if (root) new MutationObserver(scan).observe(root, { childList: true });
    scan();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
