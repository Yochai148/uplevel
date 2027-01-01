// UpLevel sign-in page: the view from the FPV goggles (owned by the dashboard session).
// Behind the sign-in box a drone flies slowly through race gates (canvas), with goggle-style readouts in the corners.
// After a successful sign-in it speeds up through the last gate and fades into the site.
// The scene lives outside #root, so redrawing the page does not restart it. The readouts are decoration only.
// People who ask for reduced motion get one still picture. index.html holds the box itself (R) and calls loginSteps().

function loginSteps() {
  return '<ol class="lsteps">' + ['נרשמים כאן', 'המדריך מאשר', 'מתקינים את התוכנה', 'טסים'].map(function (s, i) { return '<li><b>' + (i + 1) + '</b>' + s + '</li>'; }).join('') + '</ol>';
}

(function () {
  var st = document.createElement('style');
  st.textContent =
    '#fpv{position:fixed;inset:0;z-index:0;pointer-events:none;overflow:hidden;display:none;background:#050505;direction:ltr}' +
    '#fpv.on{display:block}#fpv.fly{display:block;z-index:5;background:none;animation:fpvout .9s ease-in both}#fpv.fly .osd{display:none}' +
    '@keyframes fpvout{0%,45%{opacity:1}100%{opacity:0}}' +
    '#fpv canvas{position:absolute;inset:0;width:100%;height:100%}' +
    '.osd{position:absolute;font:600 14px/1.5 Consolas,"Courier New",monospace;color:#00ff9f;letter-spacing:.06em;text-shadow:0 0 6px rgba(0,255,159,.5);padding:14px 18px}' +
    '.osd.a{left:16px;top:16px;border-left:2px solid;border-top:2px solid}.osd.b{right:16px;top:16px;border-right:2px solid;border-top:2px solid}' +
    '.osd.c{left:16px;bottom:16px;border-left:2px solid;border-bottom:2px solid}.osd.d{right:16px;bottom:16px;border-right:2px solid;border-bottom:2px solid}' +
    '.osd i{display:inline-block;width:9px;height:9px;border-radius:50%;background:#ff003c;margin-right:7px;animation:fpvrec 1.4s steps(2,jump-none) infinite}@keyframes fpvrec{from{opacity:1}to{opacity:.15}}' +
    'body.on-login #bgfx{visibility:hidden}' +
    '.login .box.lg{background:rgba(5,5,5,.93);border-color:rgba(0,255,159,.55);box-shadow:0 0 32px rgba(0,255,159,.16)}' +
    '.login .box.lg:hover{border-color:rgba(0,255,159,.55);box-shadow:0 0 32px rgba(0,255,159,.16)}' +
    '.login #gbtn{min-height:44px;display:flex;justify-content:center;margin:18px 0 8px}' +
    '.lsteps{list-style:none;margin:0 0 12px;padding:0;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;text-align:center;font-size:13px;line-height:1.35}' +
    '.lsteps b{display:block;width:26px;height:26px;line-height:24px;margin:0 auto 5px;border:1px solid var(--pu,#bc13fe);color:var(--gr)}' +
    '@media(max-width:700px){.login{padding:76px 14px}.osd{font-size:12px;padding:8px 10px}.osd.a,.osd.c{left:8px}.osd.b,.osd.d{right:8px}.osd.a,.osd.b{top:8px}.osd.c,.osd.d{bottom:8px}}' +
    '@media(prefers-reduced-motion:reduce){.osd i{animation:none}}';
  document.head.appendChild(st);

  // reduced motion in the system, or the calm setting in the site (comfort.js)
  function still() { return CF.still(); }
  var box, cv, g, rec, spd, W, H, dpr, z = 0, speed = 1.6, mode = '', last = 0, raf = 0, t0 = 0, secs = -1;
  var GAP = 9, FAR = 40;

  function build() {
    box = document.createElement('div');
    box.id = 'fpv';
    box.setAttribute('aria-hidden', 'true');
    box.innerHTML = '<canvas></canvas><div class="osd a"><i></i>REC <span>00:00</span></div><div class="osd b">BAT 16.8V</div><div class="osd c"><span>0</span> KM/H</div><div class="osd d">READY</div>';
    document.body.appendChild(box);
    cv = box.querySelector('canvas'); g = cv.getContext('2d');
    rec = box.querySelector('.a span'); spd = box.querySelector('.c span');
    window.addEventListener('resize', function () { if (mode) { size(); if (still()) draw(); else wake(); } });
    document.addEventListener('visibilitychange', wake);
  }
  function size() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5); W = innerWidth; H = innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  }
  // the race line bends gently left and right; the camera stays on it
  function bend(d) { return Math.sin(d * 0.11) * 1.6; }

  function draw() {
    var cy = H * 0.46, f = Math.max(H, W * 0.6) * 0.85, cam = bend(z), roll = Math.cos(z * 0.11) * 0.035;
    function X(x, d) { return (x + bend(z + d) - cam) * f / d; }
    function Y(y, d) { return -y * f / d; }
    function line(p, color, w, a) { g.globalAlpha = a; g.strokeStyle = color; g.lineWidth = w; g.beginPath(); p.forEach(function (q, i) { g[i ? 'lineTo' : 'moveTo'](q[0], q[1]); }); g.stroke(); }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.globalAlpha = 1; g.clearRect(0, 0, W, H);
    g.translate(W / 2, cy); g.rotate(roll); g.lineJoin = 'round';
    // floor
    var d, i, p;
    for (d = 1.5 - (z % 1.5) + 0.6; d < FAR; d += 1.5) line([[X(-26, d), Y(-1.15, d)], [X(26, d), Y(-1.15, d)]], '#bc13fe', 1, 0.5 * (1 - d / FAR));
    for (i = -26; i <= 26; i += 2) { p = []; for (d = 0.8; d < FAR; d += d < 6 ? 0.8 : 3) p.push([X(i, d), Y(-1.15, d)]); line(p, '#bc13fe', 1, 0.2); }
    // gates, far to near
    for (i = Math.floor((z + FAR) / GAP); i * GAP > z + 0.25; i--) {
      d = i * GAP - z;
      var a = Math.min(1, (FAR - d) / 14) * Math.min(1, (d - 0.25) / 0.9), c = i % 2 ? '#00ff9f' : '#00b8ff', w = Math.min(26, f * 0.055 / d);
      p = [[-1.75, -1.15], [-1.75, 1.15], [1.75, 1.15], [1.75, -1.15], [-1.75, -1.15]].map(function (q) { return [X(q[0], d), Y(q[1], d)]; });
      line(p, c, w * 2.6, a * 0.16); line(p, c, Math.max(1, w), a * 0.9); line(p, '#ffffff', Math.max(0.5, w * 0.22), a * 0.75);
    }
    g.globalAlpha = 1;
  }

  function loop(now) {
    raf = 0;
    if (!mode || document.hidden || still()) return;
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (mode === 'fly') speed += 42 * dt;
    z += speed * dt;
    draw();
    var s = Math.floor((now - t0) / 1000);
    if (s !== secs) { secs = s; rec.textContent = ('0' + Math.floor(s / 60) % 100).slice(-2) + ':' + ('0' + s % 60).slice(-2); spd.textContent = String(38 + Math.round(Math.sin(s * 0.7) * 5)); }
    raf = requestAnimationFrame(loop);
  }
  function wake() { if (mode && !still() && !document.hidden && !raf) { last = performance.now(); raf = requestAnimationFrame(loop); } }

  function show() {
    if (!box) build();
    mode = 'on'; box.className = 'on'; speed = 1.6; z = 2.5; t0 = performance.now(); secs = -1;
    size(); draw(); wake();
  }
  function hide() { mode = ''; box.className = ''; }
  function leave() {
    if (still() || document.hidden) return hide();
    mode = 'fly'; box.className = 'fly';
    setTimeout(function () { if (mode === 'fly') hide(); }, 900);
  }
  function check() {
    var login = !!document.querySelector('.login');
    if (login && mode !== 'on') show(); else if (!login && mode === 'on') leave();
  }
  new MutationObserver(check).observe(document.getElementById('root'), { childList: true });
  check();
})();
