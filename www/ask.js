/* Ask me: a floating button that opens a chat about the attendance data, answered with Gemini.
   Numbers are always calculated here, on the phone, by the tools below. Gemini only understands the
   question and writes the reply. Changes to present/absent are applied only after you tap Confirm. */
(function(){
'use strict';
try { start(); } catch(e){ try { console.log('Ask me is not available', e); } catch(x){} }

function start(){
if (typeof S === 'undefined' || typeof computeStats !== 'function' || !document.getElementById('tabs')) return;

const CK = 'attendly.gemini', DEFAULT_MODEL = 'gemini-2.5-flash';
const cfg = () => { try { return JSON.parse(localStorage.getItem(CK) || '{}') || {}; } catch(e){ return {}; } };
const setCfg = o => { try { localStorage.setItem(CK, JSON.stringify(o)); } catch(e){} };
const $a = (s, r) => (r || document).querySelector(s);
const H = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm = s => String(s == null ? '' : s).toLowerCase().replace(/\s+/g, ' ').trim();
const p2 = n => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };
const prettyD = d => { try { return new Date(d + 'T00:00:00').toLocaleDateString('en-IN', {day: 'numeric', month: 'short', year: 'numeric'}); } catch(e){ return d; } };
const prettyT = t => typeof fmtT === 'function' ? fmtT(t) : (t || 'no time');

/* ---------- styles and screen ---------- */
const css = document.createElement('style');
css.textContent = `
#askFab{position:fixed;right:14px;bottom:calc(136px + env(safe-area-inset-bottom,0px));z-index:40;height:46px;padding:0 16px 0 12px;border-radius:23px;border:0;background:var(--accent);color:var(--accent-ink);font-weight:700;font-size:15px;display:flex;align-items:center;gap:7px;box-shadow:0 3px 12px rgba(0,0,0,.28);cursor:pointer}
#askFab svg{width:20px;height:20px}
#ask{position:fixed;inset:0;z-index:60;background:var(--bg);display:flex;flex-direction:column;height:100dvh}
#ask[hidden],#askFab[hidden]{display:none}
#ask .ah{display:flex;align-items:center;gap:8px;padding:calc(10px + env(safe-area-inset-top,0px)) 12px 10px;border-bottom:1px solid var(--line);background:var(--surface)}
#ask .ah b{flex:1;font-size:17px}
#ask .ib{height:36px;min-width:36px;border-radius:10px;border:1px solid var(--line);background:var(--surface2);padding:0 10px;font-weight:600;cursor:pointer}
#askLog{flex:1;min-height:0;overflow:auto;padding:14px 12px;display:flex;flex-direction:column;gap:10px}
.am{max-width:88%;padding:10px 13px;border-radius:16px;line-height:1.4;font-size:15px;word-wrap:break-word}
.am.u{align-self:flex-end;background:var(--accent);color:var(--accent-ink);border-bottom-right-radius:5px}
.am.b{align-self:flex-start;background:var(--surface);border:1px solid var(--line);border-bottom-left-radius:5px}
.am.e{align-self:flex-start;background:var(--surface);border:1px solid var(--bad);color:var(--bad)}
.am.c{align-self:stretch;max-width:100%;background:var(--accent-soft);border:1px solid var(--accent)}
.am.c .cb{display:flex;gap:8px;margin-top:10px}
.am.c .cb button{flex:1;height:40px;border-radius:10px;border:1px solid var(--line);background:var(--surface);font-weight:700;cursor:pointer}
.am.c .cb button.go{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}
#askChips{display:flex;flex-wrap:wrap;gap:8px;padding:0 12px 8px}
#askChips button{border:1px solid var(--line);background:var(--surface);border-radius:16px;padding:7px 12px;font-size:13.5px;cursor:pointer}
#ask .ain{display:flex;gap:8px;padding:10px 12px calc(10px + env(safe-area-inset-bottom,0px));border-top:1px solid var(--line);background:var(--surface)}
#ask .ain input{flex:1;min-width:0;height:44px;border-radius:22px;border:1px solid var(--line);background:var(--surface2);padding:0 16px;font-size:16px}
#ask .ain button{height:44px;border-radius:22px;border:0;background:var(--accent);color:var(--accent-ink);font-weight:700;padding:0 18px;cursor:pointer}
#ask .ain button:disabled{opacity:.5}
#ask .ain .mic{width:44px;padding:0;display:flex;align-items:center;justify-content:center;background:var(--surface2);color:var(--ink);border:1px solid var(--line)}
#ask .ain .mic.rec{background:var(--bad);border-color:var(--bad);color:#fff;animation:askPulse 1s infinite}
@keyframes askPulse{50%{opacity:.6}}
#askSet{padding:16px;overflow:auto;flex:1}
#askSet label{display:block;font-size:13px;color:var(--muted);margin:12px 0 4px}
#askSet input{width:100%;height:44px;border-radius:10px;border:1px solid var(--line);background:var(--surface2);padding:0 12px;font-size:16px}
#askSet .btn{margin-top:14px;width:100%}
#askSet p{font-size:13.5px;color:var(--muted);line-height:1.45;margin:10px 0}
`;
document.head.appendChild(css);

const fab = document.createElement('button');
fab.id = 'askFab'; fab.type = 'button'; fab.setAttribute('aria-label', 'Ask me about attendance');
fab.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l2.2 6.3L20.5 10l-6.3 1.7L12 18l-2.2-6.3L3.5 10l6.3-1.7z"/><path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z"/></svg>Ask me';
document.body.appendChild(fab);

const panel = document.createElement('div');
panel.id = 'ask'; panel.hidden = true;
panel.innerHTML = `<div class="ah"><b>Ask me</b><button class="ib" id="askNew" type="button">New chat</button><button class="ib" id="askGear" type="button" aria-label="Settings">Key</button><button class="ib" id="askX" type="button" aria-label="Close">&#10005;</button></div>
<div id="askSet" hidden></div>
<div id="askLog"></div><div id="askChips"></div>
<form class="ain" id="askForm"><input id="askIn" type="text" autocomplete="off" placeholder="Ask about attendance" enterkeyhint="send"><button id="askMic" class="mic" type="button" aria-label="Speak"><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.9V22h2v-3.1A7 7 0 0 0 19 12z"/></svg></button><button id="askSend" type="submit">Send</button></form>`;
document.body.appendChild(panel);

let hist = [], notes = [], busy = false;
const pend = {};
const log = $a('#askLog');

function md(t){ return H(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>'); }
function bubble(cls, html){ const d = document.createElement('div'); d.className = 'am ' + cls; d.innerHTML = html; log.appendChild(d); log.scrollTop = log.scrollHeight; return d; }
function chips(){
  const box = $a('#askChips'); box.innerHTML = '';
  if (log.children.length) return;
  [['Attendance % of a student', 'What is the attendance percentage of '], ['Branch attendance %', 'What is the attendance percentage of the '], ['Students below 60%', 'Which students are below 60% in '], ['Change present/absent', 'Mark ']].forEach(([l, t]) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = l; b.onclick = () => { const i = $a('#askIn'); i.value = t; i.focus(); }; box.appendChild(b);
  });
}
function greet(){ log.innerHTML = ''; hist = []; notes = []; bubble('b', 'Hello! Ask me about attendance: a student\'s percentage, a branch\'s percentage, who is DC or NC, or ask me to change a present/absent mark. Tip: you can drag the Ask me button anywhere if it covers something.'); chips(); }

function showSettings(on){
  const s = $a('#askSet'); s.hidden = !on; log.hidden = on; $a('#askChips').hidden = on; $a('#askForm').hidden = on;
  if (!on) return;
  const c = cfg();
  s.innerHTML = `<b style="font-size:17px">Gemini key</b>
    <ol style="margin:10px 0 0;padding-left:22px;font-size:15px;line-height:1.7"><li>Open aistudio.google.com/apikey</li><li>Sign in with your Google account</li><li>Tap Create API key</li><li>Copy the key</li><li>Paste it below and tap Save</li></ol>
    <label for="askKey">API key</label><input id="askKey" type="password" autocomplete="off" value="${H(c.key || '')}" placeholder="Paste key here">
    <label for="askModel">Model</label><input id="askModel" type="text" autocomplete="off" value="${H(c.model || DEFAULT_MODEL)}">
    <button class="btn primary" id="askSave" type="button">Save</button>
    ${c.key ? '<button class="btn" id="askDel" type="button">Remove key from this phone</button>' : ''}`;
  $a('#askSave').onclick = () => { const k = $a('#askKey').value.trim(); if (!k) return; setCfg({key: k, model: $a('#askModel').value.trim() || DEFAULT_MODEL}); showSettings(false); if (!log.children.length || log.lastChild.className.includes('e')) greet(); toast('Saved'); };
  const d = $a('#askDel'); if (d) d.onclick = () => { setCfg({}); showSettings(true); };
}
function openAsk(){
  panel.hidden = false; fab.hidden = true;
  if (!cfg().key){ showSettings(true); } else { showSettings(false); if (!log.children.length) greet(); setTimeout(() => $a('#askIn').focus(), 100); }
}
function closeAsk(){ panel.hidden = true; fab.hidden = false; }
/* The button can be dragged anywhere, so it never blocks a control. The spot is remembered. */
(function(){
  const PK = 'attendly.askpos'; let moved = false, st = null;
  const place = (l, t) => { const w = window.innerWidth - fab.offsetWidth, h = window.innerHeight - fab.offsetHeight; fab.style.left = Math.max(4, Math.min(w - 4, l)) + 'px'; fab.style.top = Math.max(4, Math.min(h - 4, t)) + 'px'; fab.style.right = 'auto'; fab.style.bottom = 'auto'; };
  const restore = () => { try { const p = JSON.parse(localStorage.getItem(PK) || 'null'); if (p && fab.offsetWidth) place(p.x * window.innerWidth, p.y * window.innerHeight); } catch(e){} };
  fab.style.touchAction = 'none';
  fab.addEventListener('pointerdown', e => { st = {x: e.clientX, y: e.clientY, l: fab.getBoundingClientRect().left, t: fab.getBoundingClientRect().top}; moved = false; try { fab.setPointerCapture(e.pointerId); } catch(x){} });
  fab.addEventListener('pointermove', e => { if (!st) return; const dx = e.clientX - st.x, dy = e.clientY - st.y; if (!moved && Math.hypot(dx, dy) < 8) return; moved = true; place(st.l + dx, st.t + dy); });
  const up = () => { if (st && moved){ const r = fab.getBoundingClientRect(); try { localStorage.setItem(PK, JSON.stringify({x: r.left / window.innerWidth, y: r.top / window.innerHeight})); } catch(e){} } st = null; };
  fab.addEventListener('pointerup', up); fab.addEventListener('pointercancel', up);
  fab.addEventListener('click', e => { if (moved){ e.stopImmediatePropagation(); e.preventDefault(); moved = false; } }, true);
  window.addEventListener('resize', restore); setTimeout(restore, 0);
})();
fab.onclick = openAsk; $a('#askX').onclick = closeAsk; $a('#askGear').onclick = () => showSettings(true);
$a('#askNew').onclick = () => { showSettings(false); greet(); };
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden) closeAsk(); });

/* ---------- attendance helpers (same rules as the Dashboard) ---------- */
const statusOf = p => p >= 60 ? 'Eligible' : p >= 40 ? 'NC' : 'DC';
const pack = (p, t) => ({present: p, total: t, percent: t ? Math.round(p / t * 1000) / 10 : null, status: t ? statusOf(p / t * 100) : 'No classes yet'});
const subsOf = st => S.subjects.filter(x => x.branch === st.branch && x.sem === st.sem);
const classes = () => Object.keys(S.records).map(k => { const p = k.split('|'); return {k, date: p[0], subId: p[1], time: p[2] || ''}; });
const okDate = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '');
function tally(st, subs, from, to){
  const ids = new Set(subs.map(x => x.id)); let p = 0, t = 0;
  classes().forEach(c => { if (!ids.has(c.subId) || (from && c.date < from) || (to && c.date > to)) return; const m = S.records[c.k][st.id]; if (m){ t++; if (m === 'P') p++; } });
  return pack(p, t);
}
function normTime(t){
  if (!t) return ''; const m = String(t).trim().toLowerCase().match(/^(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?$/); if (!m) return null;
  let h = +m[1]; const mi = +(m[2] || 0); if (m[3] === 'pm' && h < 12) h += 12; if (m[3] === 'am' && h === 12) h = 0;
  return h > 23 || mi > 59 ? null : p2(h) + ':' + p2(mi);
}
function findBranch(name){
  const n = norm(name); if (!n) return S.branches.length === 1 ? S.branches[0] : '';
  return S.branches.find(b => norm(b) === n) || S.branches.find(b => norm(b).includes(n) || n.includes(norm(b))) || null;
}
const lastNum = r => { const m = String(r).match(/(\d+)\D*$/); return m ? String(+m[1]) : ''; };
function findStudents(q, branch){
  const n = norm(q); if (!n) return [];
  let pool = S.students; if (branch){ const b = findBranch(branch); if (b) pool = pool.filter(s => s.branch === b); }
  if (/^\d+$/.test(n)){ const hit = pool.filter(s => lastNum(s.roll) === String(+n)); if (hit.length) return hit; }
  const exact = pool.filter(s => norm(s.roll) === n); if (exact.length) return exact;
  const toks = n.split(' ');
  return pool.filter(s => { const nm = norm(s.name); return toks.every(t => nm.includes(t)) || norm(s.roll).includes(n); });
}
const who = s => ({name: s.name, roll: s.roll, branch: s.branch, semester: s.sem});
function subjectsFor(name, branch, sem){
  const n = norm(name); if (!n) return null;
  return S.subjects.filter(x => norm(x.name).includes(n) && (!branch || x.branch === branch) && (!sem || x.sem === +sem));
}

/* ---------- tools Gemini can call ---------- */
const tools = {
  student_attendance(a){
    const hits = findStudents(a.student, a.branch);
    if (!hits.length) return {error: 'No student matches "' + a.student + '".'};
    if (hits.length > 8) return {error: 'Too many students match. Ask for the roll number or full name.', matches: hits.slice(0, 8).map(who)};
    return {students: hits.map(st => {
      let subs = subsOf(st); if (a.subject){ subs = subs.filter(x => norm(x.name).includes(norm(a.subject))); if (!subs.length) return Object.assign(who(st), {error: 'No subject named "' + a.subject + '" for this student.'}); }
      return Object.assign(who(st), {overall: tally(st, subs, a.from_date, a.to_date), by_subject: subs.map(x => Object.assign({subject: x.name}, tally(st, [x], a.from_date, a.to_date)))});
    })};
  },
  branch_attendance(a){
    let brs = S.branches; if (a.branch){ const b = findBranch(a.branch); if (!b) return {error: 'No branch matches "' + a.branch + '".', branches: S.branches}; brs = [b]; }
    const out = brs.map(b => {
      let sts = S.students.filter(s => s.branch === b); if (a.semester) sts = sts.filter(s => s.sem === +a.semester);
      let P = 0, T = 0; const counts = {DC: 0, NC: 0, Eligible: 0, 'No classes yet': 0}; let rows = [];
      sts.forEach(st => {
        let subs = subsOf(st); if (a.subject) subs = subs.filter(x => norm(x.name).includes(norm(a.subject)));
        const r = tally(st, subs, a.from_date, a.to_date); P += r.present; T += r.total; counts[r.status]++; rows.push(Object.assign(who(st), r));
      });
      const o = {branch: b, semester: a.semester || 'all', students: sts.length, overall_percent: T ? Math.round(P / T * 1000) / 10 : null, counts};
      const f = a.status_filter, below = a.below_percent;
      if (f || below != null || a.include_students){
        if (f) rows = rows.filter(r => r.status === f); if (below != null) rows = rows.filter(r => r.percent !== null && r.percent < +below);
        rows.sort((x, y) => (x.percent == null ? 101 : x.percent) - (y.percent == null ? 101 : y.percent));
        o.listed = rows.length; o.student_list = rows.slice(0, 60).map(r => ({name: r.name, roll: r.roll, semester: r.semester, present: r.present, total: r.total, percent: r.percent, status: r.status}));
      }
      return o;
    });
    return {branches: out};
  },
  list_classes(a){
    const b = a.branch ? findBranch(a.branch) : null; if (a.branch && !b) return {error: 'No branch matches "' + a.branch + '".', branches: S.branches};
    let rows = classes().filter(c => (!a.date || c.date === a.date) && (!a.from_date || c.date >= a.from_date) && (!a.to_date || c.date <= a.to_date));
    rows = rows.map(c => ({c, sub: S.subjects.find(x => x.id === c.subId)})).filter(x => x.sub && (!b || x.sub.branch === b) && (!a.subject || norm(x.sub.name).includes(norm(a.subject))));
    rows.sort((x, y) => (y.c.date + y.c.time).localeCompare(x.c.date + x.c.time));
    return {total: rows.length, classes: rows.slice(0, 40).map(({c, sub}) => { const m = Object.values(S.records[c.k]); const pr = m.filter(v => v === 'P').length; return {date: c.date, time: c.time || null, subject: sub.name, branch: sub.branch, semester: sub.sem, present: pr, absent: m.length - pr}; })};
  },
  class_attendance(a){
    if (!okDate(a.date)) return {error: 'date must be YYYY-MM-DD'};
    const t = a.time ? normTime(a.time) : ''; if (t === null) return {error: 'time must look like 10:00 or 2:30 pm'};
    const b = a.branch ? findBranch(a.branch) : null;
    const hits = classes().filter(c => c.date === a.date && (!t || c.time === t)).map(c => ({c, sub: S.subjects.find(x => x.id === c.subId)})).filter(x => x.sub && (!b || x.sub.branch === b) && (!a.subject || norm(x.sub.name).includes(norm(a.subject))));
    if (!hits.length) return {error: 'No saved class matches.'};
    if (hits.length > 1) return {error: 'More than one class matches. Ask which one.', candidates: hits.map(({c, sub}) => ({subject: sub.name, branch: sub.branch, semester: sub.sem, time: c.time || null}))};
    const {c, sub} = hits[0], rec = S.records[c.k];
    return {class: {date: c.date, time: c.time || null, subject: sub.name, branch: sub.branch, semester: sub.sem}, marks: S.students.filter(s => rec[s.id]).map(s => ({name: s.name, roll: s.roll, mark: rec[s.id] === 'P' ? 'present' : 'absent'}))};
  },
  propose_attendance_change(a){
    if (!okDate(a.date)) return {error: 'date must be YYYY-MM-DD'};
    const mark = norm(a.status).startsWith('p') ? 'P' : norm(a.status).startsWith('a') ? 'A' : '';
    if (!mark) return {error: 'status must be present or absent'};
    const t = a.time ? normTime(a.time) : ''; if (t === null) return {error: 'time must look like 10:00 or 2:30 pm'};
    const hits = findStudents(a.student, a.branch);
    if (!hits.length) return {error: 'No student matches "' + a.student + '".'};
    if (hits.length > 1) return {error: 'More than one student matches. Ask which one.', matches: hits.slice(0, 8).map(who)};
    const st = hits[0], mine = new Set(subsOf(st).filter(x => !a.subject || norm(x.name).includes(norm(a.subject))).map(x => x.id));
    const cl = classes().filter(c => c.date === a.date && mine.has(c.subId) && (!t || c.time === t) && S.records[c.k][st.id]);
    if (!cl.length) return {error: 'No saved class for this student on that date' + (t ? ' and time' : '') + '. Nothing can be changed.'};
    if (cl.length > 1) return {error: 'More than one class matches. Ask which one.', candidates: cl.map(c => ({subject: S.subjects.find(x => x.id === c.subId).name, time: c.time || null}))};
    const c = cl[0], sub = S.subjects.find(x => x.id === c.subId), was = S.records[c.k][st.id];
    if (was === mark) return {no_change: true, message: st.name + ' is already marked ' + (mark === 'P' ? 'present' : 'absent') + ' in that class.'};
    const id = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    const text = 'Mark ' + st.name + ' (' + st.roll + ') ' + (mark === 'P' ? 'present' : 'absent') + ' in ' + sub.name + ', ' + prettyD(c.date) + ', ' + prettyT(c.time) + '. It is now ' + (was === 'P' ? 'present' : 'absent') + '.';
    pend[id] = {id, key: c.k, sid: st.id, was, mark, text}; newPend.push(id);
    return {status: 'waiting_for_the_lecturer_to_confirm', change: text};
  }
};
let newPend = [];

const obj = (props, req) => ({type: 'OBJECT', properties: props, required: req || []});
const S_ = d => ({type: 'STRING', description: d});
const decl = [
  {name: 'student_attendance', description: 'Attendance percentage of one student (found by name or roll number): overall and per subject, with Eligible/NC/DC status.', parameters: obj({student: S_('Name or roll number'), branch: S_('Branch, only if needed to tell students apart'), subject: S_('Subject name, optional'), from_date: S_('YYYY-MM-DD, optional'), to_date: S_('YYYY-MM-DD, optional')}, ['student'])},
  {name: 'branch_attendance', description: 'Attendance percentage of a branch (optionally one semester or subject), counts of Eligible/NC/DC students, and optionally the list of students (filter by status or below a percentage). Leave branch empty for all branches.', parameters: obj({branch: S_('Branch name'), semester: {type: 'INTEGER', description: 'Semester number, optional'}, subject: S_('Subject name, optional'), from_date: S_('YYYY-MM-DD, optional'), to_date: S_('YYYY-MM-DD, optional'), include_students: {type: 'BOOLEAN', description: 'Also list every student'}, status_filter: {type: 'STRING', description: 'List only students with this status', enum: ['DC', 'NC', 'Eligible']}, below_percent: {type: 'NUMBER', description: 'List only students below this percentage'}})},
  {name: 'list_classes', description: 'List saved classes (date, time, subject, branch, present and absent counts).', parameters: obj({date: S_('YYYY-MM-DD'), from_date: S_('YYYY-MM-DD'), to_date: S_('YYYY-MM-DD'), branch: S_('Branch name'), subject: S_('Subject name')})},
  {name: 'class_attendance', description: 'Who was present or absent in one saved class.', parameters: obj({date: S_('YYYY-MM-DD'), time: S_('HH:MM, optional'), subject: S_('Subject name, optional'), branch: S_('Branch name, optional')}, ['date'])},
  {name: 'propose_attendance_change', description: 'Prepare a change of one student\'s present/absent mark in one saved class. This does NOT change anything: the lecturer must confirm it.', parameters: obj({student: S_('Name or roll number'), date: S_('YYYY-MM-DD'), status: {type: 'STRING', description: 'present or absent', enum: ['present', 'absent']}, time: S_('Class time HH:MM 24-hour, if several classes that day'), subject: S_('Subject name, if several classes that day'), branch: S_('Branch, only if needed to tell students apart')}, ['student', 'date', 'status'])}
];

function system(){
  const d = new Date();
  return 'You are the assistant inside Attendly, an attendance app used by a college lecturer in India. Answer only about this app\'s attendance data. Always use the tools for facts and numbers; never calculate or guess numbers yourself, quote the tool results. ' +
    'Today is ' + today() + ' (' + d.toLocaleDateString('en-US', {weekday: 'long'}) + '). Tool dates are YYYY-MM-DD and times are HH:MM in 24-hour form. Turn words like today, yesterday or "28 Nov" into dates. ' +
    'Status rules: Eligible is 60% or more, NC is 40% to below 60%, DC is below 40%. ' +
    'Branches: ' + (S.branches.join('; ') || 'none') + '. Subjects: ' + (S.subjects.map(x => x.name + ' (' + x.branch + ', semester ' + x.sem + ')').join('; ') || 'none') + '. ' +
    'To change a present/absent mark call propose_attendance_change. It changes nothing by itself: the lecturer presses Confirm under your reply. So say you have prepared the change and ask them to confirm; never say it is already done. If several classes or students match, ask which one. ' +
    'Keep replies short and plain. No markdown tables or headings. Short lines are fine. If asked about something other than attendance, say you can only help with attendance.';
}

/* ---------- talking to Gemini ---------- */
async function gem(body){
  const c = cfg(), url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(c.model || DEFAULT_MODEL) + ':generateContent';
  const o = {method: 'POST', headers: {'Content-Type': 'application/json', 'x-goog-api-key': c.key}, body: JSON.stringify(body)};
  let r;
  try { r = typeof gfetch === 'function' ? await gfetch(url, o) : await (async () => { const x = await fetch(url, o); return {status: x.status, text: await x.text()}; })(); }
  catch(e){ throw new Error('Could not reach Gemini. Check the internet connection.'); }
  let j = {}; try { j = JSON.parse(r.text); } catch(e){}
  if (r.status >= 400){
    const m = (j.error && j.error.message) || '';
    if (r.status === 429) throw new Error('Gemini says the free limit was reached. Wait a minute and try again.');
    if (r.status === 404) throw new Error('Gemini does not know the model "' + (c.model || DEFAULT_MODEL) + '". Tap Key and change the model name.');
    if (r.status === 400 && /api key/i.test(m)) throw new Error('Gemini did not accept the key. Tap Key and paste it again.');
    if (r.status === 401 || r.status === 403) throw new Error('Gemini refused the key (' + r.status + '). Tap Key and check it.');
    throw new Error('Gemini error ' + r.status + (m ? ': ' + m.slice(0, 160) : ''));
  }
  return j;
}
function trim(){ while (hist.length > 30) hist.shift(); while (hist.length && !(hist[0].role === 'user' && hist[0].parts[0] && hist[0].parts[0].text !== undefined)) hist.shift(); }

async function ask(text, again){
  if (busy || !text.trim()) return; busy = true; $a('#askSend').disabled = true; $a('#askChips').innerHTML = '';
  if (!again) bubble('u', H(text));
  const think = bubble('b', 'Thinking...'); newPend = [];
  const base = hist.length;
  const keepNotes = notes.slice();
  hist.push({role: 'user', parts: [{text: (notes.length ? '[' + notes.join(' ') + '] ' : '') + text}]}); notes = [];
  try {
    for (let i = 0; i < 6; i++){
      trim();
      const j = await gem({systemInstruction: {parts: [{text: system()}]}, contents: hist, tools: [{functionDeclarations: decl}], toolConfig: {functionCallingConfig: {mode: 'AUTO'}}, generationConfig: {temperature: 0.2}});
      const cand = j.candidates && j.candidates[0], content = cand && cand.content;
      if (!content || !content.parts || !content.parts.length){ throw new Error('Gemini gave no answer' + (j.promptFeedback && j.promptFeedback.blockReason ? ' (' + j.promptFeedback.blockReason + ')' : '') + '. Try rephrasing.'); }
      hist.push(content);
      const calls = content.parts.filter(p => p.functionCall);
      if (!calls.length){
        const t = content.parts.map(p => p.text || '').join('').trim();
        think.remove(); bubble('b', md(t || 'Done.')); break;
      }
      const res = calls.map(p => { let out; try { const f = tools[p.functionCall.name]; out = f ? f(p.functionCall.args || {}) : {error: 'Unknown tool'}; } catch(e){ out = {error: 'Could not do that: ' + e.message}; } return {functionResponse: {name: p.functionCall.name, response: out && typeof out === 'object' ? out : {result: out}}}; });
      hist.push({role: 'user', parts: res});
      if (i === 5){ throw new Error('That took too many steps. Try a simpler question.'); }
    }
    newPend.forEach(card);
  } catch(e){ think.remove(); const eb = bubble('e', H(e.message || 'Something went wrong.') + '<div class="cb" style="margin-top:10px"><button type="button" class="rt" style="height:38px;border-radius:10px;border:1px solid var(--bad);background:var(--surface);color:var(--bad);font-weight:700;padding:0 18px;cursor:pointer">Retry</button></div>'); hist.length = base; newPend.forEach(id => delete pend[id]); notes = keepNotes.concat(notes);
    eb.querySelector('.rt').onclick = () => { if (busy) return; eb.remove(); ask(text, true); }; }
  busy = false; $a('#askSend').disabled = false;
}

/* ---------- confirm cards ---------- */
function refresh(){ try { if (typeof ui !== 'undefined' && ui.draft && !ui.dirty && typeof loadDraft === 'function') loadDraft(); render(); } catch(e){} }
function card(id){
  const p = pend[id]; if (!p) return;
  const d = bubble('c', '<b>Please confirm</b><div style="margin-top:4px">' + H(p.text) + '</div><div class="cb"><button type="button" class="no">Cancel</button><button type="button" class="go">Confirm</button></div>');
  d.querySelector('.no').onclick = () => { delete pend[id]; d.innerHTML = '<b>Cancelled</b><div style="margin-top:4px;color:var(--muted)">Nothing was changed.</div>'; notes.push('The lecturer cancelled the change: ' + p.text); };
  d.querySelector('.go').onclick = () => {
    const rec = S.records[p.key];
    if (!rec || !rec[p.sid]){ d.innerHTML = '<b>Could not change</b><div style="margin-top:4px">That class no longer exists.</div>'; return; }
    rec[p.sid] = p.mark; persist(); refresh(); notes.push('The lecturer confirmed and the change was applied: ' + p.text);
    d.innerHTML = '<b>Done</b><div style="margin-top:4px">' + H(p.text.replace(/ It is now.*$/, '')) + '</div><div class="cb"><button type="button" class="un">Undo</button></div>';
    d.querySelector('.un').onclick = () => { const r2 = S.records[p.key]; if (r2 && r2[p.sid]){ r2[p.sid] = p.was; persist(); refresh(); } notes.push('The lecturer undid that change.'); d.innerHTML = '<b>Undone</b><div style="margin-top:4px;color:var(--muted)">The original mark is back.</div>'; delete pend[id]; };
  };
}

$a('#askForm').onsubmit = e => { e.preventDefault(); const i = $a('#askIn'), t = i.value; i.value = ''; ask(t); };

/* ---------- Voice: tap the mic, speak, tap again. The words go to Gemini to be written down, then sent as your question. ---------- */
(function(){
const mic = $a('#askMic'); if (!mic) return;
let rec = null, chunks = [], stream = null, timer = 0, working = false;
const say = m => bubble('e', H(m));
function wav(buf){
  const rate = 16000, n = Math.floor(buf.duration * rate), ch = buf.getChannelData(0), ratio = buf.sampleRate / rate;
  const out = new DataView(new ArrayBuffer(44 + n * 2)), W = (o, t) => { for (let i = 0; i < t.length; i++) out.setUint8(o + i, t.charCodeAt(i)); };
  W(0, 'RIFF'); out.setUint32(4, 36 + n * 2, true); W(8, 'WAVEfmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true);
  out.setUint32(24, rate, true); out.setUint32(28, rate * 2, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true); W(36, 'data'); out.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++){ const v = Math.max(-1, Math.min(1, ch[Math.min(ch.length - 1, Math.floor(i * ratio))] || 0)); out.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true); }
  let bin = ''; const u = new Uint8Array(out.buffer); for (let i = 0; i < u.length; i += 0x8000) bin += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(bin);
}
function release(){ clearTimeout(timer); mic.classList.remove('rec'); mic.setAttribute('aria-label', 'Speak'); if (stream){ stream.getTracks().forEach(t => t.stop()); stream = null; } }
async function transcribe(blob){
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) throw new Error('This phone cannot read the recording.');
  const ctx = new AC(); let data;
  try { data = await ctx.decodeAudioData(await blob.arrayBuffer()); } finally { try { ctx.close(); } catch(e){} }
  if (data.duration < 0.4) return '';
  const j = await gem({contents: [{role: 'user', parts: [{text: 'Write down exactly what the speaker says, in the language spoken. The topic is student attendance: names, roll numbers, dates, times, percentages, branches, present and absent. Reply with only the words spoken. If nothing can be heard, reply with nothing.'}, {inlineData: {mimeType: 'audio/wav', data: wav(data)}}]}]});
  const p = j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts || [];
  return p.map(x => x.text || '').join('').trim();
}
async function stopAndSend(){
  const r = rec; rec = null; if (!r) return;
  const done = new Promise(res => { r.onstop = res; }); try { r.stop(); } catch(e){}
  await done; release();
  const blob = new Blob(chunks, {type: r.mimeType || 'audio/webm'}); chunks = [];
  working = true; mic.disabled = true; const wait = bubble('b', 'Listening to the recording…');
  try {
    const t = await transcribe(blob); wait.remove();
    if (!t) say('I could not hear anything. Tap the mic and try again.'); else ask(t);
  } catch(e){ wait.remove(); say(e && e.message || 'Could not read the recording.'); }
  working = false; mic.disabled = false;
}
async function begin(){
  if (!cfg().key){ showSettings(true); return; }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') return say('Voice is not available on this phone.');
  try { stream = await navigator.mediaDevices.getUserMedia({audio: true}); }
  catch(e){ return say('Microphone is blocked. Open phone Settings, Apps, Attendly, Permissions, and allow Microphone.'); }
  try { rec = new MediaRecorder(stream); } catch(e){ release(); return say('Voice is not available on this phone.'); }
  chunks = []; rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
  rec.start(); mic.classList.add('rec'); mic.setAttribute('aria-label', 'Stop and send');
  timer = setTimeout(() => { if (rec) stopAndSend(); }, 60000);
}
mic.onclick = () => { if (working || busy) return; if (rec) stopAndSend(); else begin(); };
$a('#askX').addEventListener('click', () => { if (rec){ try { rec.onstop = null; rec.stop(); } catch(e){} rec = null; chunks = []; release(); } });
})();
window.__askTools = tools;
}
})();

/* ---------- "Update available" message ----------
   Each GitHub build is published as a release. The app compares its own build number (version.json,
   written during the build) with the newest release and offers the new APK. */
(function(){
try { setTimeout(check, 3000); document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); }); } catch(e){}
const UK = 'attendly.update';
let last = 0, shown = 0;
const info = () => { try { return JSON.parse(localStorage.getItem(UK) || '{}') || {}; } catch(e){ return {}; } };
const save = o => { try { localStorage.setItem(UK, JSON.stringify(o)); } catch(e){} };
async function check(manual){
  try {
    if (!manual && Date.now() - last < 30 * 60 * 1000) return ''; last = Date.now();
    const me = await (await fetch('version.json?' + Date.now(), {cache: 'no-store'})).json();
    if (!me || !me.build || !me.repo) return 'This app has no version information.';
    const url = 'https://api.github.com/repos/' + me.repo + '/releases/latest', o = {method: 'GET', headers: {'Accept': 'application/vnd.github+json'}};
    const r = typeof gfetch === 'function' ? await gfetch(url, o) : await (async () => { const x = await fetch(url, o); return {status: x.status, text: await x.text()}; })();
    if (r.status === 404) return 'No update has been published yet.';
    if (r.status !== 200) return 'Could not check (' + r.status + '). Check the internet and that the repo is public.';
    const rel = JSON.parse(r.text), n = +String(rel.tag_name || '').replace(/\D/g, '');
    const apk = (rel.assets || []).find(a => /\.apk$/i.test(a.name || ''));
    if (!n || !apk) return 'No update has been published yet.';
    if (n <= +me.build) return 'You have the latest version (' + me.build + ').';
    if (!manual && info().skip >= n) return '';
    banner(n, +me.build, apk.browser_download_url, manual);
    return 'Version ' + n + ' is ready. You have version ' + me.build + '.';
  } catch(e){ return manual ? 'Could not check. Check the internet.' : ''; }
}
function banner(n, mine, link, force){
  const old = document.getElementById('updBar'); if (force && old) old.remove();
  if (!force && (shown === n || old)) return; shown = n;
  if (!document.getElementById('updCss')){ const st = document.createElement('style'); st.id = 'updCss';
  st.textContent = '#updBar{position:fixed;left:12px;right:12px;top:calc(64px + env(safe-area-inset-top,0px));z-index:45;background:var(--ink);color:var(--bg);border-radius:14px;padding:12px 14px;box-shadow:0 4px 16px rgba(0,0,0,.3);display:flex;gap:10px;align-items:center}#updBar div{flex:1;font-size:14px;line-height:1.35}#updBar button{height:38px;border-radius:10px;border:0;padding:0 14px;font-weight:700;cursor:pointer}#updBar .g{background:var(--accent);color:var(--accent-ink)}#updBar .l{background:transparent;color:var(--bg);border:1px solid var(--bg)}';
  document.head.appendChild(st); }
  const d = document.createElement('div'); d.id = 'updBar';
  d.innerHTML = '<div><b>Update available</b><br>Version ' + n + ' is ready. You have version ' + mine + '.</div><button class="l" type="button">Later</button><button class="g" type="button">Download</button>';
  document.body.appendChild(d);
  d.querySelector('.l').onclick = () => { save({skip: n}); d.remove(); };
  d.querySelector('.g').onclick = async () => {
    try { const T = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.AppTools; if (T && T.openUrl) await T.openUrl({url: link}); else window.open(link, '_blank'); } catch(e){ try { window.open(link, '_blank'); } catch(x){} }
    d.remove();
  };
}
/* "Check for updates" button in the Developer window */
function card(){
  const v = document.getElementById('view'); if (!v || !v.querySelector('.dev') || v.querySelector('#updCard')) return;
  const c = document.createElement('div'); c.className = 'card'; c.id = 'updCard';
  c.innerHTML = '<h2>App updates</h2><p class="hint" id="updMsg">Tap the button to see if a newer version is ready.</p><button class="btn primary" id="updBtn" type="button" style="width:100%">Check for updates</button>';
  v.appendChild(c);
  fetch('version.json?' + Date.now(), {cache: 'no-store'}).then(r => r.json()).then(j => { if (j && j.build) c.querySelector('#updMsg').textContent = 'Installed version: ' + j.build + '. Tap the button to see if a newer version is ready.'; }).catch(() => {});
  c.querySelector('#updBtn').onclick = async () => {
    const m = c.querySelector('#updMsg'), b = c.querySelector('#updBtn'); b.disabled = true; m.textContent = 'Checking...';
    m.textContent = (await check(true)) || 'Done.'; b.disabled = false;
  };
}
try { const v = document.getElementById('view'); if (v){ new MutationObserver(card).observe(v, {childList: true}); card(); } } catch(e){}
})();
