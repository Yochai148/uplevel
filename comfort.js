// Comfort and accessibility settings: text size, calm mode (no motion, no moving background) and strong contrast.
// Loaded in <head>, before the page is drawn, so the chosen settings apply at once. Kept on this device only.
// Classes on <html>: z1/z2 = larger text, calm, hc. The styles are in comfort.css.
var CF = (function () {
  var KEY = 'uplevel_view', root = document.documentElement, v = { z: 0, calm: false, hc: false };
  try { var s = JSON.parse(localStorage.getItem(KEY) || '{}'); v.z = s.z === 1 || s.z === 2 ? s.z : 0; v.calm = !!s.calm; v.hc = !!s.hc; } catch (x) {}
  var mq = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : null;

  function apply() {
    root.classList.toggle('z1', v.z === 1); root.classList.toggle('z2', v.z === 2);
    root.classList.toggle('calm', v.calm); root.classList.toggle('hc', v.hc);
    window.dispatchEvent(new Event('resize'));
  }
  function set(k, x) { v[k] = x; try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} apply(); }
  function still() { return v.calm || !!(mq && mq.matches); }

  function open() {
    var d = document.getElementById('cf');
    if (!d) {
      d = document.createElement('dialog');
      d.id = 'cf'; d.setAttribute('aria-labelledby', 'cft');
      d.innerHTML = '<h2 id="cft">תצוגה ונגישות</h2>' +
        '<fieldset><legend>גודל הטקסט</legend>' + ['רגיל', 'גדול', 'גדול מאוד'].map(function (t, i) { return '<label><input type="radio" name="cfz" value="' + i + '"> ' + t + '</label>'; }).join('') + '</fieldset>' +
        '<label class="cfl"><input type="checkbox" id="cfcalm"><span><b>תצוגה רגועה</b><small>בלי תנועה ובלי רקע זז</small></span></label>' +
        '<label class="cfl"><input type="checkbox" id="cfhc"><span><b>ניגודיות גבוהה</b><small>טקסט וגבולות בולטים יותר</small></span></label>' +
        '<p class="mu">ההגדרות נשמרות במכשיר הזה בלבד. נתקלת בקושי להשתמש באתר? אפשר לכתוב ל-<a href="mailto:uplevel.fpv@gmail.com">uplevel.fpv@gmail.com</a>.</p>' +
        '<button class="btn" type="button" id="cfx">סגור</button>';
      document.body.appendChild(d);
      d.addEventListener('change', function (ev) {
        var t = ev.target;
        if (t.name === 'cfz') set('z', +t.value); else if (t.id === 'cfcalm') set('calm', t.checked); else if (t.id === 'cfhc') set('hc', t.checked);
      });
      d.addEventListener('click', function (ev) { if (ev.target === d || ev.target.id === 'cfx') d.close(); });
    }
    d.querySelectorAll('[name=cfz]')[v.z].checked = true;
    d.querySelector('#cfcalm').checked = v.calm; d.querySelector('#cfhc').checked = v.hc;
    if (!d.open) { if (d.showModal) d.showModal(); else d.setAttribute('open', ''); }
  }
  apply();
  return { open: open, still: still };
})();
