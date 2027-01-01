// ---------------- learning area ("לומדה"): course presentations per stage
// Owned by the learning-content session. index.html only adds the nav item, the view call and this script tag.
// The presentations are NOT in this public repo: the server sends them only to signed-in staff and active trainees.
// Each lesson = { id, stage, title, size ('16:9' or '4:3'), css, faces: [google fonts href], slides: [section html] }.
var L = { list: null, cur: null, curId: '', i: 0, err: '', busy: false, full: false, keep: {} }; // keep = lessons already downloaded (about 5 MB each)

function learnAsk(action, extra) {
  var b = S.session ? { session: S.session, action: action } : { idToken: S.token, action: action };
  for (var k in extra) b[k] = extra[k];
  return fetch(API_URL, { method: 'POST', body: JSON.stringify(b) }).then(function (r) { return r.json(); });
}

// lessons the user finished (reached the last slide), kept on this device only
var learnSeen = { all: function () { try { return JSON.parse(localStorage.getItem('uplevel_seen') || '{}'); } catch (x) { return {}; } },
  add: function (id) { try { var a = learnSeen.all(); a[id] = 1; localStorage.setItem('uplevel_seen', JSON.stringify(a)); } catch (x) {} } };

// the slide to come back to in each lesson, kept on this device only
var learnPos = { all: function () { try { return JSON.parse(localStorage.getItem('uplevel_pos') || '{}') || {}; } catch (x) { return {}; } },
  set: function (id, i) { try { var a = learnPos.all(); if (i) a[id] = i; else delete a[id]; localStorage.setItem('uplevel_pos', JSON.stringify(a)); } catch (x) {} } };

function learnLoad() {
  if (L.busy) return;
  if (DEMO) { L.list = learnDemo().map(function (x) { return { id: x.id, stage: x.stage, title: x.title, n: x.slides.length }; }); R(); return; }
  L.busy = true; L.err = '';
  learnAsk('learn', {}).then(function (d) {
    L.busy = false;
    if (d.ok) L.list = d.lessons; else L.err = d.error === 'bad-login' ? 'פג תוקף הכניסה. התחבר שוב.' : 'לא הצלחנו לטעון את השיעורים (' + e(d.error) + ').';
    if (S.view == 'learn') R();
  }).catch(function () { L.busy = false; L.err = 'אין חיבור לשרת. נסה שוב.'; if (S.view == 'learn') R(); });
}

// quiet = called from the browser history, which already holds this step
function learnOpen(id, quiet) {
  if (!quiet) hist({ v: 'learn', l: id }, !!L.curId);
  L.curId = id; L.i = 0; L.cur = null; L.err = '';
  if (DEMO) L.keep[id] = learnDemo().filter(function (x) { return x.id == id; })[0];
  if (L.keep[id]) { learnReady(L.keep[id]); return; }
  R(); learnTop();
  learnAsk('lesson', { id: id }).then(function (d) {
    if (L.curId != id) return;
    if (d.ok) { if (Object.keys(L.keep).length >= 4) L.keep = {}; L.keep[id] = d.lesson; if (S.view == 'learn') learnReady(d.lesson); return; }
    L.err = d.error === 'bad-login' ? 'פג תוקף הכניסה. התחבר שוב.' : 'לא הצלחנו לפתוח את השיעור (' + e(d.error) + ').'; learnFull(false);
    if (S.view == 'learn') R();
  }).catch(function () { if (L.curId != id) return; L.err = 'אין חיבור לשרת.'; learnFull(false); if (S.view == 'learn') R(); });
}
function learnReady(l) {
  var at = learnPos.all()[L.curId] || 0;
  L.cur = l; L.i = at > 0 && at < l.slides.length - 1 ? at : 0;
  R(); learnTop();
  var b = document.getElementById('lnx'); if (b) b.focus({ preventScroll: true });
}
function learnClose() { learnFull(false); if ((history.state || {}).l) { history.back(); return; } L.cur = null; L.curId = ''; R(); }
// whole-screen slides: a CSS layer (works on iPhone too), plus the browser's own full screen where it exists
function learnFull(on) {
  var was = L.full, d = document, v = d.getElementById('lv');
  L.full = on; if (v) v.classList.toggle('lfull', on); d.body.classList.toggle('lk', on);
  var b = d.getElementById('lfb'); if (b) b.textContent = on ? 'יציאה ממסך מלא' : '⛶ מסך מלא';
  if (on && !was && d.documentElement.requestFullscreen) d.documentElement.requestFullscreen().then(function () { return screen.orientation && screen.orientation.lock ? screen.orientation.lock('landscape') : 0; }).catch(function () {});
  if (!on && d.fullscreenElement) d.exitFullscreen().catch(function () {});
  learnFit();
}
document.addEventListener('fullscreenchange', function () { if (!document.fullscreenElement && L.full) learnFull(false); });
function learnNext() { var a = L.list || [], k = a.map(function (x) { return x.id; }).indexOf(L.curId); return k >= 0 ? a[k + 1] : null; }
function learnTop() { var v = document.getElementById('lv'); if (v && v.scrollIntoView) v.scrollIntoView({ block: 'start' }); }

function learnView() {
  if (!L.list && !L.err) learnLoad();
  var h = '<h1>📚 לומדה</h1><p class="sub">מצגות הקורס לפי שלבים. לחץ על שיעור כדי לפתוח אותו.</p>';
  if (L.err) h += '<p class="bad" role="alert">' + L.err + '</p><p><button class="btn" onclick="' + (L.curId ? 'learnOpen(L.curId,true)' : 'L.err=\'\';R()') + '">נסה שוב</button></p>';
  if (L.curId && !L.err) h += learnViewer();
  if (!L.list) return h + (L.err ? '' : '<div class="box"><p class="ldr mu" role="status" style="margin:0">טוען שיעורים...</p></div>');
  if (!L.list.length) return h + '<div class="box"><h2>עוד אין שיעורים</h2><p class="mu" style="margin:0">המצגות יופיעו כאן אחרי שהמדריך הראשי יעלה אותן.</p></div>';
  var stages = [], by = {}, seen = learnSeen.all(), pos = learnPos.all();
  L.list.forEach(function (l) { if (!by[l.stage]) { by[l.stage] = []; stages.push(l.stage); } by[l.stage].push(l); });
  stages.forEach(function (s) {
    var done = by[s].filter(function (l) { return seen[l.id]; }).length, n = by[s].length;
    h += '<div class="box"><h2 style="display:flex;justify-content:space-between;align-items:center;gap:10px">' + e(s) + '<span class="pill">' + (done ? 'נצפו ' + done + ' מתוך ' + n : n == 1 ? 'שיעור אחד' : n + ' שיעורים') + '</span></h2>' + (done ? '<div class="bar lpg"><i style="width:' + done / n * 100 + '%"></i></div>' : '') +
      by[s].map(function (l) {
        return '<div class="flag ls' + (l.id == L.curId ? ' on' : '') + '" tabindex="0" role="button" onclick="learnOpen(\'' + e(l.id) + '\')" onkeydown="rowKey(event)"><span><b>' + e(l.title) + '</b> <small>· ' + l.n + ' שקופיות</small></span>' +
          (seen[l.id] ? '<span class="ok go">✓ נצפה</span>' : pos[l.id] > 0 && pos[l.id] < l.n ? '<span class="warn go">המשך משקופית ' + (pos[l.id] + 1) + ' ◂</span>' : '<span class="mu go">פתח ◂</span>') + '</div>';
      }).join('') + '</div>';
  });
  return h;
}

function learnViewer() {
  var l = L.cur, title = l ? l.title : (L.list || []).filter(function (x) { return x.id == L.curId; }).map(function (x) { return x.title; })[0] || '';
  var h = '<div class="box' + (L.full ? ' lfull' : '') + '" id="lv"><div class="lhd"><h2>' + e(title) + '</h2><span>' + (l ? '<button class="btn g" id="lfb" onclick="learnFull(!L.full)">' + (L.full ? 'יציאה ממסך מלא' : '⛶ מסך מלא') + '</button>' : '') + '<button class="btn g" onclick="learnClose()">✕ סגור</button></span></div>';
  if (!l) return h + '<p class="ldr mu" role="status">טוען מצגת, זה יכול לקחת כמה שניות...</p></div>';
  var w = l.size == '4:3' ? 1440 : 1920;
  h += '<div class="lsw" id="lsw" style="--r:' + w / 1080 + ';aspect-ratio:' + w + '/1080" ontouchstart="learnTs(event)" ontouchend="learnTe(event)"><iframe id="lfr" title="שקופית" sandbox="" scrolling="no" style="width:' + w + 'px"></iframe></div>' +
    '<div class="lct"><button class="btn g" id="lpv" onclick="learnGo(-1)">▸ הקודמת</button><span class="mu" id="lct" role="status"></span><button class="btn" id="lnx" onclick="learnFwd()">הבאה ◂</button></div><div class="bar" style="margin-top:10px"><i id="lbar"></i></div></div>';
  setTimeout(learnShow, 0);
  return h;
}

function learnDoc(l, slide) {
  var w = l.size == '4:3' ? 1440 : 1920;
  var im = l.imgs || {};
  slide = String(slide).replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<aside[\s\S]*?<\/aside>/gi, '')
    .replace(/img:([0-9a-f]+)/g, function (m, k) { return /^data:image\/[a-z+]+;base64,[A-Za-z0-9+\/=]+$/.test(im[k] || '') ? im[k] : m; });
  return '<!DOCTYPE html><html dir="rtl"><head><meta charset="utf-8">' + (l.faces || []).filter(function (f) { return /^https:\/\/fonts\.googleapis\.com\//.test(f); }).map(function (f) { return '<link rel="stylesheet" href="' + e(f) + '">'; }).join('') +
    '<style>html,body{margin:0;width:' + w + 'px;height:1080px;overflow:hidden}section{width:' + w + 'px;height:1080px;box-sizing:border-box;position:relative;overflow:hidden}img{max-width:100%}' + String(l.css || '').replace(/<\/style/gi, '') + '</style></head><body>' + slide + '</body></html>';
}

function learnShow() {
  var l = L.cur, f = document.getElementById('lfr'), wr = document.getElementById('lsw'), c = document.getElementById('lct');
  if (!l || !f || !wr) return;
  // a new frame for each slide: changing srcdoc in place would add a step to the browser history, and Back would not close the lesson
  var nf = f.cloneNode(false); nf.srcdoc = learnDoc(l, l.slides[L.i]); f.replaceWith(nf); f = nf;
  var last = L.i == l.slides.length - 1, pv = document.getElementById('lpv'), nx = document.getElementById('lnx');
  c.textContent = 'שקופית ' + (L.i + 1) + ' מתוך ' + l.slides.length;
  f.title = l.title + ', שקופית ' + (L.i + 1);
  document.getElementById('lbar').style.width = (L.i + 1) / l.slides.length * 100 + '%';
  pv.setAttribute('aria-disabled', String(!L.i)); pv.style.opacity = L.i ? '' : .4;
  nx.textContent = !last ? 'הבאה ◂' : learnNext() ? 'לשיעור הבא ◂' : '✓ סיום';
  learnFit();
  learnPos.set(L.curId, last ? 0 : L.i);
  if (last) learnSeen.add(L.curId);
}
function learnFit() { var f = document.getElementById('lfr'), wr = document.getElementById('lsw'); if (!f || !wr || !L.cur) return; var w = L.cur.size == '4:3' ? 1440 : 1920; f.style.transform = 'scale(' + (wr.clientWidth / w) + ')'; }
function learnGo(d) { var l = L.cur; if (!l) return; var n = L.i + d; if (n < 0 || n >= l.slides.length) return; L.i = n; learnShow(); }
// the button goes on to the next lesson after the last slide; arrows and swipes stop there
function learnFwd() { var l = L.cur, nx; if (!l) return; if (L.i < l.slides.length - 1) { learnGo(1); return; } nx = learnNext(); if (nx) learnOpen(nx.id); else learnClose(); }
var learnX = null;
function learnTs(ev) { learnX = ev.touches[0].clientX; }
function learnTe(ev) { if (learnX == null) return; var dx = ev.changedTouches[0].clientX - learnX; learnX = null; if (Math.abs(dx) > 40) learnGo(dx > 0 ? 1 : -1); }
window.addEventListener('resize', learnFit);
document.addEventListener('keydown', function (ev) {
  if (S.view != 'learn' || !L.cur || /INPUT|SELECT|TEXTAREA/.test((ev.target || {}).tagName || '')) return;
  if (ev.key == 'ArrowLeft') learnGo(1); else if (ev.key == 'ArrowRight') learnGo(-1); else if (ev.key == 'Escape' && !document.querySelector('dialog[open]')) { if (L.full) learnFull(false); else learnClose(); }
});

(function () {
  var st = document.createElement('style');
  st.textContent = '.ls{border-color:var(--gr)}.ls.on{background:#28302f}.ls:hover{background:#28302f}' +
    '.lsw{position:relative;width:100%;overflow:hidden;border-radius:8px;border:1px solid var(--ln);background:#0b0d0f;direction:ltr;touch-action:pan-y}' +
    '.lsw iframe{position:absolute;top:0;left:0;height:1080px;border:0;transform-origin:0 0;background:#fff}';
  document.head.appendChild(st);
})();

// demo lessons (?demo): sample text only, not course material
function learnDemo() {
  if (window.LEARN_DEMO) return window.LEARN_DEMO;
  var css = 'section{padding:120px;background:#121518;color:#e6eaec;font-family:Heebo,sans-serif;direction:rtl;display:flex;flex-direction:column;gap:40px}h1{font-size:120px;margin:0;color:#6ee7a0}h2{font-size:80px;margin:0}p{font-size:40px;margin:0}';
  var f = ['https://fonts.googleapis.com/css2?family=Heebo:wght@400;800&display=swap'];
  function deck(id, stage, title, n) { var s = ['<section style="justify-content:center"><p>' + stage + '</p><h1>' + title + '</h1><p>מצגת לדוגמה</p></section>']; for (var i = 2; i <= n; i++) s.push('<section><h2>שקופית ' + i + '</h2><p>כאן יופיע תוכן השיעור.</p></section>'); return { id: id, stage: stage, title: title, css: css, faces: f, slides: s }; }
  return [deck('d1', 'שלב 1 – היכרות', 'מה זה FPV', 5), deck('d2', 'שלב 1 – היכרות', 'הכרת הסימולטור', 4), deck('d3', 'שלב 2 – ריחוף ושליטה', 'ריחוף במקום', 6)];
}
