// ---------------- learning area ("לומדה"): course presentations per stage
// Owned by the learning-content session. index.html only adds the nav item, the view call and this script tag.
// The presentations are NOT in this public repo: the server sends them only to signed-in staff and active trainees.
// Each lesson = { id, stage, title, size ('16:9' or '4:3'), css, faces: [google fonts href], slides: [section html] }.
var L = { list: null, cur: null, curId: '', i: 0, err: '', busy: false };

function learnAsk(action, extra) {
  var b = S.session ? { session: S.session, action: action } : { idToken: S.token, action: action };
  for (var k in extra) b[k] = extra[k];
  return fetch(API_URL, { method: 'POST', body: JSON.stringify(b) }).then(function (r) { return r.json(); });
}

// lessons the user finished (reached the last slide), kept on this device only
var learnSeen = { all: function () { try { return JSON.parse(localStorage.getItem('uplevel_seen') || '{}'); } catch (x) { return {}; } },
  add: function (id) { try { var a = learnSeen.all(); a[id] = 1; localStorage.setItem('uplevel_seen', JSON.stringify(a)); } catch (x) {} } };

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

function learnOpen(id) {
  L.curId = id; L.i = 0; L.cur = null; L.err = '';
  if (DEMO) { L.cur = learnDemo().filter(function (x) { return x.id == id; })[0]; R(); learnTop(); return; }
  R(); learnTop();
  learnAsk('lesson', { id: id }).then(function (d) {
    if (L.curId != id) return;
    if (d.ok) L.cur = d.lesson; else L.err = 'לא הצלחנו לפתוח את השיעור (' + e(d.error) + ').';
    if (S.view == 'learn') R();
  }).catch(function () { L.err = 'אין חיבור לשרת. נסה שוב.'; if (S.view == 'learn') R(); });
}
function learnClose() { L.cur = null; L.curId = ''; R(); }
function learnTop() { var v = document.getElementById('lv'); if (v && v.scrollIntoView) v.scrollIntoView({ block: 'start' }); }

function learnView() {
  if (!L.list && !L.err) learnLoad();
  var h = '<h1>📚 לומדה</h1><p class="sub">מצגות הקורס לפי שלבים. לחץ על שיעור כדי לפתוח אותו.</p>';
  if (L.err) h += '<p class="bad">' + L.err + '</p>';
  if (L.curId) h += learnViewer();
  if (!L.list) return h + (L.err ? '' : '<div class="box"><p class="mu" style="margin:0">טוען שיעורים...</p></div>');
  if (!L.list.length) return h + '<div class="box"><h2>עוד אין שיעורים</h2><p class="mu" style="margin:0">המצגות יופיעו כאן אחרי שהמדריך הראשי יעלה אותן.</p></div>';
  var stages = [], by = {}, seen = learnSeen.all();
  L.list.forEach(function (l) { if (!by[l.stage]) { by[l.stage] = []; stages.push(l.stage); } by[l.stage].push(l); });
  stages.forEach(function (s) {
    h += '<div class="box"><h2 style="display:flex;justify-content:space-between;align-items:center;gap:10px">' + e(s) + '<span class="pill">' + by[s].length + ' שיעורים</span></h2>' +
      by[s].map(function (l) {
        return '<div class="flag ls' + (l.id == L.curId ? ' on' : '') + '" tabindex="0" role="button" onclick="learnOpen(\'' + e(l.id) + '\')" onkeydown="if(event.key==\'Enter\')learnOpen(\'' + e(l.id) + '\')"><span><b>' + e(l.title) + '</b> <small>· ' + l.n + ' שקופיות</small></span>' +
          (seen[l.id] ? '<span class="ok" style="font-size:13px;white-space:nowrap">✓ נצפה</span>' : '<span class="mu" style="font-size:13px;white-space:nowrap">פתח ◂</span>') + '</div>';
      }).join('') + '</div>';
  });
  return h;
}

function learnViewer() {
  var l = L.cur, title = l ? l.title : (L.list || []).filter(function (x) { return x.id == L.curId; }).map(function (x) { return x.title; })[0] || '';
  var h = '<div class="box" id="lv"><h2 style="display:flex;justify-content:space-between;align-items:center;gap:10px"><span>' + e(title) + '</span><button class="btn g" onclick="learnClose()">✕ סגור</button></h2>';
  if (!l) return h + '<p class="mu">טוען מצגת...</p></div>';
  var w = l.size == '4:3' ? 1440 : 1920;
  h += '<div class="lsw" id="lsw" style="aspect-ratio:' + w + '/1080" ontouchstart="learnTs(event)" ontouchend="learnTe(event)"><iframe id="lfr" title="שקופית" sandbox="" scrolling="no" style="width:' + w + 'px"></iframe></div>' +
    '<div class="bar-row" style="justify-content:space-between;margin:12px 0 0"><button class="btn g" onclick="learnGo(-1)">▸ הקודמת</button><span class="mu" id="lct"></span><button class="btn" onclick="learnGo(1)">הבאה ◂</button></div></div>';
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
  f.srcdoc = learnDoc(l, l.slides[L.i]);
  c.textContent = 'שקופית ' + (L.i + 1) + ' מתוך ' + l.slides.length;
  learnFit();
  if (L.i == l.slides.length - 1) learnSeen.add(L.curId);
}
function learnFit() { var f = document.getElementById('lfr'), wr = document.getElementById('lsw'); if (!f || !wr || !L.cur) return; var w = L.cur.size == '4:3' ? 1440 : 1920; f.style.transform = 'scale(' + (wr.clientWidth / w) + ')'; }
function learnGo(d) { var l = L.cur; if (!l) return; var n = L.i + d; if (n < 0 || n >= l.slides.length) return; L.i = n; learnShow(); }
var learnX = null;
function learnTs(ev) { learnX = ev.touches[0].clientX; }
function learnTe(ev) { if (learnX == null) return; var dx = ev.changedTouches[0].clientX - learnX; learnX = null; if (Math.abs(dx) > 40) learnGo(dx > 0 ? 1 : -1); }
window.addEventListener('resize', learnFit);
document.addEventListener('keydown', function (ev) {
  if (S.view != 'learn' || !L.cur || /INPUT|SELECT|TEXTAREA/.test((ev.target || {}).tagName || '')) return;
  if (ev.key == 'ArrowLeft') learnGo(1); else if (ev.key == 'ArrowRight') learnGo(-1); else if (ev.key == 'Escape') learnClose();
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
