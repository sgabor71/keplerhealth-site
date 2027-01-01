'use strict';
// The app stores. Empty = not there yet: the page says "coming soon".
var ANDROID = '';
var IPHONE = '';

// The same words as in the app (shared_item.dart).
var DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function str(v) { return typeof v === 'string' ? v : ''; }
function day(s) {
  var m = /^(\d{4})-(\d\d)-(\d\d)/.exec(str(s));
  if (!m) throw new Error('date');
  var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return DAYS[(d.getUTCDay() + 6) % 7] + ' ' + d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear();
}
function and(l) { return l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1]; }
function every(n, unit) {
  var one = unit.replace(/s$/, '');
  return n === 1 ? 'Every ' + one : 'Every ' + n + ' ' + one + 's';
}
function two(n) { return (n < 10 ? '0' : '') + n; }
function clock(m) { return two(Math.floor(m / 60)) + ':' + two(m % 60); }

function medLines(f) {
  var out = [], p = f.p;
  function dose(v) { return p.u === 'mg' ? v + ' mg' : v + (v === 1 ? ' tablet' : ' tablets'); }
  out.push((f.s === 1 ? 'Supplement' : 'Medicine') + ', ' + (f.iv || f.t ? 'with' : 'no') + ' reminders');
  if (f.d) out.push(str(f.d));
  if (f.iv) out.push(every(f.iv, str(f.iu)) + (f.st ? ', from ' + f.st : ''));
  else if (f.t) out.push((f.w ? 'Every ' + and(str(f.w).split(',').map(function (x) { return DAYS[x - 1]; })) : 'Every day') + ' at ' + and(str(f.t).split(',')));
  if (f.qs) out.push('Only between ' + f.qs + ' and ' + f.qe);
  if (p) {
    out.push('The dose changes, from ' + day(p.sd) + ':');
    p.s.forEach(function (s, i) {
      out.push(i === p.s.length - 1 && p.t === 'stay' ? '• ' + dose(s[0]) + ' from then on' : '• ' + dose(s[0]) + ' for ' + (s[2] === 1 ? '1 day' : s[2] + ' days'));
    });
    if (p.t === 'stop') out.push('• then stop');
  }
  if (f.sd) out.push('Starts ' + day(f.sd));
  if (f.cd) out.push('For ' + f.cd + ' doses');
  if (f.ed && !p) out.push('Last day: ' + day(f.ed));
  return out;
}

function planText(p) {
  if (p.kind === 'daily') return 'Every day at ' + clock(p.hour * 60 + p.minute);
  if (p.kind === 'every') return every(p.every || 1, p.unit) + ' at ' + clock(p.hour * 60 + p.minute);
  return Object.keys(p.days).sort().map(function (k) { return DAYS[k - 1] + ' ' + clock(p.days[k]); }).join(', ');
}

function describe(j) {
  var f = j.f, title = str(f.n), lines, when = -1;
  if (j.k === 'med') lines = medLines(f);
  else if (j.k === 'appt') {
    when = 1;
    lines = ['Appointment', day(f.da) + (f.ti ? ' at ' + f.ti : '')];
    if (f.tn) lines.push(str(f.tn));
    if (f.wn) lines.push('With: ' + f.wn);
    if (f.wa) lines.push(str(f.wa));
    if (f.wp) lines.push('Phone: ' + f.wp);
  } else if (j.k === 'own') lines = [planText(f.pl)];
  else if (j.k === 'book') {
    title = (f.bk === 'chase' ? 'Chase a referral' : 'Book an appointment') + (title ? ': ' + title : '');
    when = 0;
    lines = ['Reminder: ' + day(f.da) + ' at ' + f.da.slice(11, 16)];
    if (f.rn) lines.push('Then ' + every(f.rn, str(f.ru)).toLowerCase());
  } else throw new Error('kind');
  var at = new Date(j.at * 1000);
  return {
    heading: j.k === 'med' || j.k === 'appt' ? 'Add ' + title : 'Add a reminder: ' + title.charAt(0).toUpperCase() + title.slice(1),
    lines: lines,
    when: when,
    from: (j.by ? 'Shared by ' + j.by : 'Shared') + ', ' + at.getDate() + ' ' + MONTHS[at.getMonth()] + '.'
  };
}

// A short link (since 1 January 2027): "2" and the kind, the hidden code,
// when it was sent, by who, whose; then the fields. The first links were JSON.
function open(s) {
  if (s[0] === '{') return JSON.parse(s);
  if (!/^[2-9][A-Za-z]\u001f/.test(s)) throw new Error('data');
  if (s[0] !== '2') return { v: +s[0] };
  var p = s.split('\u001f'), f = {};
  if (p.length < 5) throw new Error('data');
  p.slice(5).forEach(function (x) {
    var m = /^([a-z]{1,2})([:=])/.exec(x);
    if (!m) throw new Error('field');
    f[m[1]] = m[2] === '=' ? JSON.parse(x.slice(m[0].length)) : x.slice(m[0].length);
  });
  return { v: 1, at: parseInt(p[2], 36), by: p[3], k: { m: 'med', a: 'appt', o: 'own', b: 'book' }[p[0][1].toLowerCase()], f: f };
}

function read(hash) {
  var data = hash.replace(/^#/, '').replace(/[=\/]+$/, '');
  if (!/^[A-Za-z0-9_-]{10,8000}$/.test(data)) throw new Error('data');
  var bin = atob(data.replace(/-/g, '+').replace(/_/g, '/'));
  var bytes = Uint8Array.from(bin, function (c) { return c.charCodeAt(0); });
  return { data: data, json: open(new TextDecoder().decode(bytes)) };
}

function show() {
  var item = document.getElementById('item'), app = document.getElementById('app'), problem = document.getElementById('problem');
  item.textContent = '';
  item.hidden = app.hidden = true;
  problem.hidden = true;
  try {
    var r = read(location.hash);
    // Only ever added as plain text, never as part of the page.
    function add(tag, text, cls) { var e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; item.appendChild(e); }
    if (r.json.v === 1) {
      var d = describe(r.json);
      add('h2', d.heading);
      d.lines.forEach(function (l, i) { add('p', l, i === d.when ? 'when' : ''); });
      add('p', d.from, 'from');
      item.hidden = false;
    }
    document.getElementById('open').href = 'keplerhealth://share/' + r.data;
    app.hidden = false;
  } catch (e) {
    problem.hidden = false;
  }
}

// "Would you like to download it?": the right store for this phone.
function ask(yes) {
  var ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua), android = /Android/.test(ua);
  var a = document.getElementById('android'), i = document.getElementById('iphone');
  a.hidden = !ANDROID || ios;
  i.hidden = !IPHONE || android;
  if (ANDROID) a.href = ANDROID;
  if (IPHONE) i.href = IPHONE;
  var none = a.hidden && i.hidden;
  document.getElementById('stores').hidden = none;
  document.getElementById('soon').hidden = !none;
  document.getElementById('ask').hidden = !yes;
  document.getElementById('none').hidden = yes;
}
document.getElementById('none').addEventListener('click', function () { ask(true); });
document.getElementById('no').addEventListener('click', function () { ask(false); });
// Still looking at this page after the tap: the app did not open.
document.getElementById('open').addEventListener('click', function () {
  var left = false;
  function gone() { left = true; ask(false); }
  document.addEventListener('visibilitychange', gone, { once: true });
  window.addEventListener('blur', gone, { once: true });
  setTimeout(function () { if (!left && !document.hidden) ask(true); }, 2500);
});
window.addEventListener('hashchange', show);
show();
