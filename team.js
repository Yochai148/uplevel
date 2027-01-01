// ---------------- team area: stage-pass feed and team chat (owned by the team-feed session)
// index.html only adds the script tag, the nav item, the view call, and stageBox(t) in the instructor's trainee card.
// The server (team.gs) decides who sees which team: a trainee only their own, staff the teams they manage.
// going = writes on their way, out = texts on their way, draft = typed and not sent, retry = texts whose sending failed
function teamFresh() { return { d: null, sq: '', busy: false, err: '', msg: '', poll: 0, who: '', req: 0, writes: 0, wseq: 0, going: {}, out: {}, draft: {}, retry: {} }; }
var TM = teamFresh();

function teamAsk(action, extra) {
  if (DEMO) return Promise.resolve(teamDemo(action, extra || {}));
  var b = S.session ? { session: S.session, action: action } : { idToken: S.token, action: action };
  for (var k in extra) b[k] = extra[k];
  // after a minute without an answer the request counts as failed, so nothing stays locked
  return Promise.race([fetch(API_URL, { method: 'POST', body: JSON.stringify(b) }).then(function (r) { return r.json(); }),
    new Promise(function (ok, no) { setTimeout(function () { no(new Error('timeout')); }, 60000); })]);
}
var TEAM_ERR = { blocked: 'המדריך חסם אותך מכתיבה בצוות.', 'slow-down': 'רגע, שלחת הרבה הודעות. נסה שוב בעוד דקה.', 'bad-input': 'ההודעה ריקה או ארוכה מדי.', 'not-allowed': 'אין הרשאה לפעולה הזו.' };
function teamErr(d) { return d.error === 'bad-login' ? 'פג תוקף הכניסה. התחבר שוב.' : TEAM_ERR[d.error] || 'שגיאה (' + e(d.error) + ').'; }

// silent = background refresh: never shows "loading", never wipes what is being typed
function teamLoad(silent) {
  if (silent && (TM.busy || TM.writes)) return;
  var tm = TM, req = ++TM.req, seq = TM.wseq;
  TM.busy = true; if (!silent) TM.err = '';
  // an answer is dropped if a newer refresh replaced it, or if something was written since it was asked for: it would hide the new message
  function old() { if (tm !== TM || req != TM.req) return true; TM.busy = false; return !!TM.d && seq != TM.wseq; }
  teamAsk('team', { squad: TM.sq }).then(function (d) {
    if (old()) return;
    if (d.ok) { TM.d = d; TM.sq = d.squad; TM.err = ''; } else if (!silent) TM.err = teamErr(d);
    teamPaint();
  }, function () { if (!old() && !silent) { TM.err = 'אין חיבור לשרת. נסה שוב.'; teamPaint(); } });
}
var TEAM_NET = 'אין חיבור לשרת. נסה שוב.';
// a write: the server answers with the fresh team view. The same write is not sent again while it is on its way.
// gives 'ok', 'no' (refused) or 'net' (no clear answer: it may or may not have been saved)
function teamDo(action, extra) {
  var tm = TM, sq = TM.sq, key = [action, extra.kind, extra.postId, extra.emoji, extra.id, extra.email].join('|');
  if (TM.going[key]) return Promise.resolve('no');
  TM.going[key] = true; TM.writes++; TM.wseq++;
  extra.squad = sq;
  function end() { delete tm.going[key]; tm.writes--; tm.wseq++; }
  return teamAsk(action, extra).then(function (d) {
    end();
    if (d.ok) { if (tm.sq == sq) teamTake(tm, d, extra.postId); tm.msg = ''; } else tm.msg = teamErr(d);
    teamPaint(); return d.ok ? 'ok' : d.error == 'server-error' ? 'net' : 'no';
  }, function () { end(); tm.msg = TEAM_NET; teamPaint(); return 'net'; });
}
// the answer to a write is the whole view, or (new server, for a text) only the text that was saved
function teamTake(tm, d, postId) {
  if (d.chat) { tm.d = d; return; }
  var p = tm.d && postId ? tm.d.posts.filter(function (x) { return x.id == postId; })[0] : null, list = postId ? p && p.comments : tm.d && tm.d.chat;
  if (list && d.saved && !list.some(function (m) { return m.id == d.saved.id; })) list.push(d.saved);
}
function teamId() { return window.crypto && crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, function () { return (Math.random() * 16 | 0).toString(16); }); }
// my own texts in a team view: the chat, or the comments of one post
function teamMine(d, postId) { var p = d && postId ? d.posts.filter(function (x) { return x.id == postId; })[0] : null; return (postId ? p ? p.comments : [] : d ? d.chat : []).filter(function (m) { return m.mine; }); }
function teamFlat(s) { return String(s).replace(/\s+/g, ' ').trim(); }
// sends one text, once: the box empties at once and the text waits as "sending". A failed text goes back to the box.
function teamPost(postId) {
  var tm = TM, sq = TM.sq, k = postId ? 'c:' + postId : 'chat:' + sq, x = document.getElementById(postId ? 'c_' + postId : 'tmsg'), v = x ? x.value.trim() : '';
  if (!v || TM.out[k]) return;
  var again = !!TM.retry[k] && TM.retry[k].text == v, cid = again ? TM.retry[k].cid : teamId(), known = teamMine(TM.d, postId).map(function (m) { return m.id; });
  TM.out[k] = v; TM.draft[k] = ''; TM.msg = '';
  var sent = teamDo(postId ? 'teamReply' : 'teamChat', postId ? { postId: postId, kind: 'comment', text: v, cid: cid, again: again, lite: true } : { text: v, cid: cid, again: again, lite: true });
  teamPaint();
  var box = document.getElementById(postId ? 'c_' + postId : 'tmsg'), log = document.getElementById('tchat');
  if (box) box.focus();
  if (!postId && log) log.scrollTop = log.scrollHeight;
  sent.then(function (r) {
    if (r != 'net') return r;
    // no clear answer: look whether the text was saved after all, before offering to send it again
    tm.msg = ''; teamPaint();
    return new Promise(function (ok) { setTimeout(ok, 3000); }).then(function () { return teamAsk('team', { squad: sq }); }).then(function (d) {
      if (!d.ok || d.squad != sq) return r;
      if (tm.sq == sq) { tm.d = d; tm.wseq++; }
      return teamMine(d, postId).some(function (m) { return known.indexOf(m.id) < 0 && teamFlat(m.text) == teamFlat(v); }) ? 'ok' : r;
    }).catch(function () { return r; });
  }).then(function (r) {
    delete tm.out[k];
    if (r == 'ok') delete tm.retry[k];
    else {
      tm.retry[k] = { text: v, cid: cid };
      tm.draft[k] = v + (tm.draft[k] ? (postId ? ' ' : '\n') + tm.draft[k] : '');
      if (r == 'net') tm.msg = 'ההודעה לא נשלחה כי אין תשובה מהשרת. הטקסט חזר לתיבה, אפשר לנסות שוב.';
    }
    teamPaint();
    if (r == 'ok') teamLoad(true); // brings what others wrote meanwhile
  });
}

function teamView() {
  // someone else signed in on this page: nothing of the previous person stays
  var who = [S.data.role, S.data.me.name, S.data.me.squad].join('|');
  if (TM.who != who) { var poll = TM.poll; TM = teamFresh(); TM.poll = poll; TM.who = who; }
  if (!TM.d && !TM.busy && !TM.err) teamLoad();
  if (!TM.poll) TM.poll = setInterval(function () { if (S.view == 'team' && S.data && !document.hidden) teamLoad(true); }, 20000);
  return '<div id="team">' + teamInner() + '</div>';
}
// repaints only the team area, keeping typed text and focus
function teamPaint() {
  var box = document.getElementById('team');
  if (!box || S.view != 'team') return;
  var f = document.activeElement, fid = f && box.contains(f) ? f.id : '', a = fid && f.selectionStart, z = fid && f.selectionEnd;
  var log = document.getElementById('tchat'), top = log ? log.scrollTop : 0, atEnd = !log || log.scrollHeight - log.scrollTop - log.clientHeight < 40;
  box.innerHTML = teamInner();
  if (fid) { var y = document.getElementById(fid); if (y) { y.focus(); if (typeof a == 'number' && y.setSelectionRange) y.setSelectionRange(a, z); } }
  log = document.getElementById('tchat'); if (log) log.scrollTop = atEnd ? log.scrollHeight : top;
}

var TEAM_DOTS = '<span class="tdots" >שולח<i></i><i></i><i></i></span>';
function teamStageName(n) { return n > 4 ? 'סיים את כל השלבים' : 'שלב ' + n; }
function teamInner() {
  var d = TM.d, staff = S.data.role != 'trainee', sq = d ? d.squad : S.data.me.squad;
  var h = '<h1>' + (staff ? '💬 צוותים' : sq ? '🛩 צוות ' + e(sq) : '🛩 הצוות שלי') + '</h1>';
  if (TM.err) return h + '<p class="bad">' + TM.err + '</p><p><button class="btn g" onclick="TM.err=\'\';teamLoad()">נסה שוב</button></p>';
  if (!d) return h + '<p class="ldr mu" role="status">טוען...</p>';
  if (!d.squad) return h + '<p class="mu">' + (staff ? 'אין עדיין צוותים עם חניכים.' : 'עוד לא שובצת לצוות. כשהמדריך ישבץ אותך, יופיעו כאן החדשות והצ\'אט של הצוות.') + '</p>';
  h += '<p class="sub">' + (staff ? 'הפיד והצ\'אט של כל צוות. רק החניכים של הצוות ומדריכי הצוות רואים אותם.' : 'רק חברי הצוות והמדריכים רואים את מה שנכתב כאן.') + '</p>';
  if (staff && d.squads.length > 1) h += '<div class="bar-row">' + d.squads.map(function (s, i) { return '<button class="btn' + (s == d.squad ? '' : ' g') + '" onclick="teamPick(' + i + ')">צוות ' + e(s) + '</button>'; }).join('') + '</div>';
  if (TM.msg) h += '<p class="bad" role="alert">' + TM.msg + '</p>';
  return h + '<div class="grid2 tm"><div class="box"><h2>🏆 מעברי שלב</h2>' + teamFeed(d) + '</div><div class="box"><h2>💬 הצ\'אט של צוות ' + e(d.squad) + '</h2>' + teamChat(d) + '</div></div>' + teamMembers(d, staff);
}
function teamPick(i) { TM.sq = TM.d.squads[i]; TM.d = null; TM.msg = ''; teamPaint(); teamLoad(); }
function teamWhen(iso) { return dt(iso); }

function teamFeed(d) {
  if (!d.posts.length) return '<p class="mu">עוד אין מעברי שלב בצוות. כשהמדריך יאשר לחבר צוות מעבר שלב, זה יופיע כאן.</p>';
  return d.posts.map(function (p) {
    var next = p.stage + 1, head = p.stage >= d.stageMax ? (p.mine ? 'סיימת' : 'סיים/ה') + ' את כל ' + d.stageMax + ' השלבים!' : (p.mine ? 'עברת' : 'עבר/ה') + ' לשלב ' + next + '!';
    var reacts = d.emoji.map(function (em) {
      var n = p.react[em] || 0, on = p.mineReact.indexOf(em) >= 0;
      return '<button class="tre' + (on ? ' on' : '') + '" aria-pressed="' + on + '" title="' + (on ? 'בטל' : 'הוסף') + '" aria-label="תגובת ' + em + (n ? ', ' + n : '') + '" onclick="teamDo(\'teamReply\',{postId:\'' + p.id + '\',kind:\'emoji\',emoji:\'' + em + '\'})">' + em + (n ? ' <b>' + n + '</b>' : '') + '</button>';
    }).join('');
    var com = p.comments.map(function (c) {
      return '<div class="tcm"><b>' + e(c.name) + (c.staff ? ' <span class="pill">מדריך</span>' : '') + '</b> <span class="tx">' + e(c.text) + '</span> <small class="mu">' + teamWhen(c.at) + '</small>' + teamDel('comment', c) + '</div>';
    }).join('');
    var del = S.data.role != 'trainee' ? ' <button class="tx-x" title="מחק את ההודעה מהפיד" aria-label="מחק את ההודעה מהפיד" onclick="teamDel2(\'post\',\'' + p.id + '\')">✕</button>' : '';
    var k = 'c:' + p.id, out = TM.out[k];
    if (out) com += '<div class="tcm tout"><span class="tx">' + e(out) + '</span> <small class="mu">' + TEAM_DOTS + '</small></div>';
    return '<div class="tpost"><div class="tph"><span class="tbig">🎉</span><div><b>' + e(p.name) + '</b> ' + head + '<small class="mu"> · ' + teamWhen(p.at) + del + '</small>' +
      (p.note ? '<div class="tnote">' + e(p.by || 'המדריך') + ': ' + e(p.note) + '</div>' : '') + '</div></div><div class="trow">' + reacts + '</div>' + com +
      (d.blocked ? '' : '<div class="tin"><input id="c_' + p.id + '" data-k="' + k + '" value="' + e(TM.draft[k]) + '" oninput="teamType(this)" maxlength="300" placeholder="כתוב תגובה..." aria-label="תגובה" onkeydown="if(event.key==\'Enter\')teamPost(\'' + p.id + '\')"><button class="btn g"' + (out ? ' disabled' : '') + ' onclick="teamPost(\'' + p.id + '\')">' + (out ? TEAM_DOTS : 'שלח') + '</button></div>') + '</div>';
  }).join('');
}
function teamType(x) { TM.draft[x.getAttribute('data-k')] = x.value; }
// delete button: staff on everything, a trainee on their own text
function teamDel(kind, x) {
  if (!x.mine && S.data.role == 'trainee') return '';
  return ' <button class="tx-x" title="מחק" aria-label="מחק" onclick="teamDel2(\'' + kind + '\',\'' + x.id + '\')">✕</button>';
}
function teamDel2(kind, id) { if (confirm(kind == 'post' ? 'למחוק את ההודעה על מעבר השלב מהפיד? השלב עצמו לא משתנה.' : 'למחוק את ההודעה?')) teamDo('teamDelete', { kind: kind, id: id }); }

function teamChat(d) {
  var staff = S.data.role != 'trainee';
  var list = d.chat.map(function (m) {
    var blk = staff && m.email && !m.staff ? ' <button class="tx-x" title="' + (m.blocked ? 'בטל חסימה' : 'חסום מכתיבה') + '" aria-label="' + (m.blocked ? 'בטל חסימה של ' : 'חסום מכתיבה את ') + e(m.name) + '" onclick="teamBlock(\'' + e(m.email) + '\',' + !m.blocked + ')">' + (m.blocked ? '🔓' : '🚫') + '</button>' : '';
    return '<div class="tmsg' + (m.mine ? ' own' : '') + (m.staff ? ' st' : '') + '"><div><b>' + e(m.name) + '</b>' + (m.blocked ? ' <small class="bad">חסום</small>' : '') + ' <small class="mu">' + teamWhen(m.at) + '</small>' + teamDel('chat', m) + blk + '</div><div class="tx">' + e(m.text) + '</div></div>';
  }).join('');
  var k = 'chat:' + d.squad, out = TM.out[k];
  if (out) list += '<div class="tmsg own tout"><div><small class="mu">' + TEAM_DOTS + '</small></div><div class="tx">' + e(out) + '</div></div>';
  var box = '<div class="tlog" id="tchat" tabindex="0" role="region" aria-label="הודעות הצוות">' + (list || '<p class="mu">עוד אין הודעות. אפשר להתחיל!</p>') + '</div>';
  if (d.blocked) return box + '<p class="warn">המדריך חסם אותך מכתיבה בצ\'אט ובתגובות. אפשר עדיין לקרוא ולהוסיף אימוג\'י.</p>';
  return box + '<div class="tin"><textarea id="tmsg" data-k="' + e(k) + '" oninput="teamType(this)" rows="2" maxlength="500" placeholder="כתוב הודעה לצוות... (Enter שולח, Shift+Enter שורה חדשה)" aria-label="הודעה לצוות" onkeydown="if(event.key==\'Enter\'&&!event.shiftKey){event.preventDefault();teamPost()}">' + e(TM.draft[k]) + '</textarea><button class="btn"' + (out ? ' disabled' : '') + ' onclick="teamPost()">' + (out ? TEAM_DOTS : 'שלח') + '</button></div>';
}

// names are looked up here, never written into the button's code: a name is free text
function teamBlock(email, on) {
  var name = (TM.d.members.concat(TM.d.chat).filter(function (m) { return m.email == email; })[0] || {}).name || email;
  if (!confirm(on ? 'לחסום את ' + name + ' מכתיבה בצ\'אט ובתגובות של הצוות? אפשר לבטל בכל רגע.' : 'לבטל את החסימה של ' + name + '?')) return;
  teamDo('teamBlock', { email: email, on: on });
}

// the trainee's page data already holds the average of the whole cohort
function teamAvg() {
  var a = S.data.classAvgWeekH, n = S.data.classSize;
  return typeof a != 'number' ? '' : '<p style="margin:12px 0 0">📊 ממוצע המחזור השבוע: <b class="ok">' + fmtM(a) + '</b> דקות באוויר <small class="mu">(כל המחזור, ' + (n == 1 ? 'חניך אחד' : n + ' חניכים') + ', לא רק הצוות)</small></p>';
}
function teamMembers(d, staff) {
  if (!d.members.length) return '';
  return '<div class="box"><h2>👥 חברי הצוות</h2><div class="tmem">' + d.members.map(function (m) {
    return '<span class="pill">' + e(m.name) + (m.me ? ' (אני)' : '') + ' · ' + teamStageName(m.stage) + (staff && m.blocked ? ' · <span class="bad">חסום</span>' : '') +
      (staff ? ' <button class="tx-x" title="' + (m.blocked ? 'בטל חסימה' : 'חסום מכתיבה') + '" aria-label="' + (m.blocked ? 'בטל חסימה של ' : 'חסום מכתיבה את ') + e(m.name) + '" onclick="teamBlock(\'' + e(m.email) + '\',' + !m.blocked + ')">' + (m.blocked ? '🔓' : '🚫') + '</button>' : '') + '</span>';
  }).join('') + '</div>' + (staff ? '' : teamAvg()) + (staff ? '<p class="mu" style="margin:10px 0 0;font-size:13px">🚫 חוסם חניך מכתיבה בצ\'אט ובתגובות של הצוות (קריאה ואימוג\'י נשארים). 🔓 מבטל. מעבר שלב מאשרים בכרטיס החניך.</p>' : '') + '</div>';
}

// ---------------- the stage box in the instructor's trainee card
function stageBox(t) {
  if (!S.data || S.data.role == 'trainee') return '';
  var n = t.stage || 1, done = n > 4;
  return '<div class="box" id="stg"><h2>שלב בסילבוס: ' + teamStageName(n) + '</h2>' + (done ? '<p class="ok" style="margin:0">✓ החניך סיים את כל השלבים.</p>' :
    '<p class="mu" style="margin:0 0 8px;font-size:14px">אישור מעבר שלב מעדכן את העמודה "שלב" בגיליון ומפרסם הודעה לחניכים של צוות ' + e(t.squad || '-') + ', שיכולים להגיב עליה.</p><div class="tin"><input id="stgNote" maxlength="300" placeholder="הערה לצוות (לא חובה), למשל: כל הכבוד על הפליפים" aria-label="הערה לצוות"><button class="btn" onclick="stageUp(' + S.sel + ',this)">✓ אשר מעבר ל' + (n >= 4 ? 'סיום כל השלבים' : 'שלב ' + (n + 1)) + '</button></div>') + '<p role="status" id="stgMsg" class="mu" style="margin:8px 0 0"></p></div>';
}
function stageUp(i, btn) {
  var t = S.data.trainees[i], n = t.stage || 1, note = (document.getElementById('stgNote') || {}).value || '';
  if (!confirm('לאשר ל' + t.name + ' מעבר ' + (n >= 4 ? 'לסיום כל השלבים' : 'משלב ' + n + ' לשלב ' + (n + 1)) + '? ההודעה תופיע לחניכי הצוות.')) return;
  btn.disabled = true;
  teamAsk('teamStage', { email: t.email, from: n, note: note }).then(function (d) {
    if (d.ok) { t.stage = d.stage; TM.d = null; R(); var m = document.getElementById('stgMsg'); if (m) { m.className = 'ok'; m.textContent = '✓ נשמר והתפרסם בפיד של הצוות.'; } return; }
    if (d.stage) t.stage = d.stage;
    btn.disabled = false;
    var m2 = document.getElementById('stgMsg'); if (m2) { m2.className = 'bad'; m2.textContent = d.error == 'changed' ? 'השלב כבר עודכן בינתיים (עכשיו ' + teamStageName(d.stage) + '). רענן את הדף.' : teamErr(d); }
  }).catch(function () { btn.disabled = false; var m3 = document.getElementById('stgMsg'); if (m3) { m3.className = 'bad'; m3.textContent = 'אין חיבור לשרת. רענן את הדף ובדוק אם השלב עודכן.'; } });
}

// ---------------- demo mode: sample team, kept in memory only
var TD = null;
function teamDemo(action, x) {
  var staff = S.data.role != 'trainee', me = staff ? 'מדריך לדוגמה (מדריך)' : S.data.me.name, now = Date.now();
  if (!TD) TD = { posts: [{ id: 'p1', at: new Date(now - 5 * 3600000).toISOString(), name: 'יובל כהן', stage: 1, note: 'ריחוף יציב, כל הכבוד!', by: 'מדריך לדוגמה', react: { '👏': 3, '🔥': 1 }, mineReact: [], comments: [{ id: 'c1', at: new Date(now - 4 * 3600000).toISOString(), name: 'איתי מזרחי', text: 'אלוף!!', mine: false }] }],
    chat: [{ id: 'm1', at: new Date(now - 3 * 3600000).toISOString(), name: 'איתי מזרחי', text: 'מישהו טס היום ב-Pole Position?', email: 'demo2@example.com' }, { id: 'm2', at: new Date(now - 2 * 3600000).toISOString(), name: 'מדריך לדוגמה (מדריך)', text: 'זכרו: יעד שבועי עד מוצאי שבת 🙂', staff: true }],
    blocked: {} };
  var id = 'x' + now;
  if (action == 'teamStage') return { ok: true, stage: x.from + 1 };
  if (action == 'teamChat') TD.chat.push({ id: id, at: new Date().toISOString(), name: me, text: x.text, mine: true, staff: staff });
  if (action == 'teamReply') TD.posts.forEach(function (p) {
    if (p.id != x.postId) return;
    if (x.kind == 'comment') p.comments.push({ id: id, at: new Date().toISOString(), name: me, text: x.text, mine: true, staff: staff });
    else { var k = p.mineReact.indexOf(x.emoji); if (k >= 0) { p.mineReact.splice(k, 1); p.react[x.emoji]--; } else { p.mineReact.push(x.emoji); p.react[x.emoji] = (p.react[x.emoji] || 0) + 1; } }
  });
  if (action == 'teamDelete') { TD.chat = TD.chat.filter(function (m) { return m.id != x.id; }); TD.posts = TD.posts.filter(function (p) { return p.id != x.id; }); TD.posts.forEach(function (p) { p.comments = p.comments.filter(function (c) { return c.id != x.id; }); }); }
  if (action == 'teamBlock') TD.blocked[x.email] = x.on;
  var members = [['נועם לוי', 1, 'demo0@example.com'], ['יובל כהן', 2, 'demo1@example.com'], ['איתי מזרחי', 1, 'demo2@example.com']].map(function (m) { return { name: m[0], stage: m[1], me: !staff && m[0] == S.data.me.name, email: staff ? m[2] : undefined, blocked: !!TD.blocked[m[2]] }; });
  TD.chat.forEach(function (m) { m.blocked = !!TD.blocked[m.email]; if (!staff) delete m.email; });
  return { ok: true, staff: staff, squads: staff ? ['אלפא', 'בראבו'] : ['אלפא'], squad: 'אלפא', emoji: ['👏', '🔥', '🚀', '💪', '🎉', '❤️'], stageMax: 4, blocked: false, members: members, posts: TD.posts, chat: TD.chat };
}

// styles of the team area (kept here so index.html stays small)
(function () {
  var s = document.createElement('style');
  s.textContent = '.tpost{padding:12px 0;border-bottom:1px solid var(--ln)}.tpost:last-child{border:0}.tph{display:flex;gap:10px;align-items:flex-start}.tbig{font-size:26px;line-height:1}' +
    '.tnote{margin-top:4px;padding:6px 10px;background:var(--p2);border-inline-start:3px solid var(--gr);font-size:14px}' +
    '.trow{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}.tre{background:var(--p2);border:1px solid var(--ln);border-radius:99px;padding:2px 10px;cursor:pointer;font-size:15px}.tre.on{border-color:var(--gr);box-shadow:0 0 8px rgba(0,255,159,.35)}.tre b{font-size:12px}' +
    '.tcm{font-size:14px;padding:3px 0}.tx{white-space:pre-wrap;overflow-wrap:anywhere}.tin{display:flex;gap:8px;margin-top:8px}.tin input,.tin textarea{flex:1;min-width:0;background:var(--p2);border:1px solid var(--ln);padding:8px 10px;font:inherit;color:inherit;resize:vertical}' +
    '.tx-x{background:none;border:0;color:var(--mu);cursor:pointer;padding:0 4px;font-size:13px}.tx-x:hover{color:var(--rd)}' +
    '.tout{opacity:.75}.tdots{white-space:nowrap}.tdots i{display:inline-block;width:5px;height:5px;margin-inline-start:4px;border-radius:50%;background:currentColor;animation:tdot 1.2s infinite}.tdots i:nth-child(2){animation-delay:.2s}.tdots i:nth-child(3){animation-delay:.4s}@keyframes tdot{0%,60%,100%{opacity:.25;transform:none}30%{opacity:1;transform:translateY(-3px)}}@media(prefers-reduced-motion:reduce){.tdots i{animation:none}}.tlog{max-height:440px;overflow-y:auto;display:flex;flex-direction:column;gap:8px;padding:4px}.tmsg{background:var(--p2);border:1px solid var(--ln);padding:7px 11px;max-width:88%;align-self:flex-start;font-size:14px}' +
    '.tmsg.own{align-self:flex-end;border-color:var(--grd);background:rgba(0,255,159,.07)}.tmsg.st{border-inline-start:3px solid var(--pu,#6ee7a0)}.tmem{display:flex;flex-wrap:wrap;gap:8px}.tmem .pill{font-size:13px;padding:3px 10px}';
  document.head.appendChild(s);
})();
