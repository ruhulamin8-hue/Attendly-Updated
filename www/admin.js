/* Admin side: import every branch, semester and student once, publish it to GitHub, and every teacher's app
   picks it up ("Update students" in the Import window, and automatically when the app opens).
   Open Admin: Developer window, tap your photo 7 times quickly. */
(function(){
'use strict';
try { start(); } catch(e){ try { console.error('admin.js', e); } catch(x){} }

function start(){
if (typeof S === 'undefined' || typeof persist !== 'function' || !document.getElementById('view')) return;
const q = (s, r) => (r || document).querySelector(s);
const E = x => String(x == null ? '' : x).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const get = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch(e){ return d; } };
const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch(e){} };
const RK = 'attendly.roster', AK = 'attendly.admin', IK = 'attendly.rosterinfo', GK = 'attendly.gcid', GRK = 'attendly.rostergroups', PK = 'attendly.rosterpop';
const say = m => { try { toast(m); } catch(e){} };
const two = n => String(n).padStart(2, '0');
const when = t => { const d = new Date(t); return two(d.getDate()) + '/' + two(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + two(d.getHours()) + ':' + two(d.getMinutes()); };

async function http(url, method, headers, body){
  if (typeof gfetch === 'function') return gfetch(url, {method, headers, body});
  const r = await fetch(url, {method, headers, body}); return {status: r.status, text: await r.text()};
}
let repoName = '';
async function repo(){
  if (repoName) return repoName;
  try { const j = await (await fetch('version.json?' + Date.now(), {cache: 'no-store'})).json(); if (j && j.repo) repoName = j.repo; } catch(e){}
  return repoName || get(AK, {}).repo || '';
}

/* ---------- teacher side: get the list and merge it in ---------- */
async function fetchRoster(){
  const rp = await repo(); if (!rp) throw new Error('This app does not know where the student list is kept.');
  const r = await http('https://api.github.com/repos/' + rp + '/contents/roster.json?t=' + Date.now(), 'GET', {'Accept': 'application/vnd.github.raw+json'});
  if (r.status === 404) throw new Error('The admin has not published a student list yet.');
  if (r.status !== 200) throw new Error('Could not reach GitHub (' + r.status + '). Check the internet and that the repo is public.');
  const j = JSON.parse(r.text);
  if (!j || !Array.isArray(j.students)) throw new Error('The student list file is not valid.');
  return j;
}
function applyRoster(j){
  if (S.sample){ S = {branches: [], subjects: [], students: [], records: {}, sample: false}; try { ui.subjectId = ''; ui.draft = null; } catch(e){} }
  const low = x => String(x).trim().toLowerCase();
  const canon = b => (S.branches.find(x => low(x) === low(b)) || b);
  const key = (b, s, r) => low(b) + '|' + s + '|' + low(r);
  const inc = new Map();
  (j.students || []).forEach(x => { if (x && x.name && x.branch && +x.sem) inc.set(key(x.branch, +x.sem, x.roll), x); });
  (j.branches || []).concat(Array.from(inc.values()).map(x => x.branch)).forEach(b => { if (b && !S.branches.some(y => low(y) === low(b))) S.branches.push(b); });
  let added = 0, updated = 0, removed = 0, kept = 0;
  inc.forEach((x, k) => {
    const ex = S.students.find(s => key(s.branch, s.sem, s.roll) === k);
    if (ex){ ex.name = x.name; if (x.cat) ex.cat = x.cat; ex.src = 'roster'; updated++; }
    else { S.students.push({id: 't' + Math.random().toString(36).slice(2, 9), roll: String(x.roll), name: x.name, sem: +x.sem, branch: canon(x.branch), cat: x.cat || '', src: 'roster'}); added++; }
  });
  S.students = S.students.filter(s => {
    if (s.src !== 'roster' || inc.has(key(s.branch, s.sem, s.roll))) return true;
    const used = Object.keys(S.records || {}).some(k => S.records[k] && S.records[k][s.id] !== undefined);
    if (used){ kept++; return true; } removed++; return false;
  });
  if (typeof j.gcid === 'string' && /^[\w.-]+\.apps\.googleusercontent\.com$/.test(j.gcid.trim())) { put(GK, j.gcid.trim()); put('attendly.gcidAdmin', true); }
  persist(); put(IK, {rev: j.rev, at: Date.now(), n: inc.size});
  try { render(); } catch(e){}
  return {added, updated, removed, kept};
}
let syncing = false, lastAuto = 0, note = '', noteBad = false;
async function sync(manual){
  if (syncing){ if (manual) paintCard('Checking...'); return; } syncing = true; if (manual) paintCard('Checking...');
  try {
    const j = await fetchRoster(), info = get(IK, {});
    const prevG = get(GRK, {}).g || [], nowG = summary(j), same = (a, b) => a.b === b.b && a.s === b.s;
    put(GRK, {rev: j.rev, g: nowG}); paintCard(); watchNative(await repo(), j.rev);
    const isNew = manual ? info.rev !== j.rev : !(info.rev && j.rev <= info.rev);
    if (isNew){
      let items = nowG.filter(g => { const o = prevG.find(x => same(x, g)); return !o || o.n !== g.n || o.lo !== g.lo || o.hi !== g.hi; }).map(g => ({b: g.b, s: g.s, n: g.n, t: prevG.some(x => same(x, g)) ? 'Updated' : 'New'}));
      const gone = prevG.filter(g => !nowG.some(x => same(x, g))).map(g => ({b: g.b, s: g.s, n: 0, t: 'Removed'}));
      if (!items.length) items = nowG.map(g => ({b: g.b, s: g.s, n: g.n, t: 'Updated'}));
      put(PK, {items: items.concat(gone)}); popWhenReady();
    }
    if (typeof j.gcid === 'string' && /^[\w.-]+\.apps\.googleusercontent\.com$/.test(j.gcid.trim())){ put(GK, j.gcid.trim()); put('attendly.gcidAdmin', true); try { hideGid(); } catch(e){} }
    if (!manual && info.rev && j.rev <= info.rev) return;
    const r = applyRoster(j);
    const t = r.added + ' new, ' + r.updated + ' updated' + (r.removed ? ', ' + r.removed + ' removed' : '') + (r.kept ? ', ' + r.kept + ' kept (they have attendance)' : '');
    say('Students updated'); paintCard(t);
  } catch(e){ if (manual) paintCard(e.message || 'Could not update', true); }
  finally { syncing = false; }
}
/* tell the phone to look for new lists even when the app is closed (Android) */
async function watchNative(rp, rev){
  try { const T = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.AppTools; if (rp && T && T.watchRoster) await T.watchRoster({repo: rp, rev: +rev || 0}); } catch(e){}
}
let popTimer = 0;
function popWhenReady(){
  if (popTimer) return; const d = get(PK, null); if (!d || !d.items || !d.items.length) return;
  const wait = () => { const l = q('#lock'); if (l && !l.hidden){ popTimer = setTimeout(wait, 1500); return; } popTimer = 0; popup(d.items); };
  wait();
}
function popup(items){
  if (q('#rosterPop')) return;
  const o = document.createElement('div'); o.id = 'rosterPop';
  o.style.cssText = 'position:fixed;inset:0;z-index:60;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;padding:20px';
  o.innerHTML = '<div style="background:var(--surface);color:var(--ink);border-radius:18px;padding:20px;width:100%;max-width:420px;max-height:80vh;overflow:auto;box-shadow:0 8px 30px rgba(0,0,0,.35)">'
    + '<h2 style="margin:0 0 4px">Students updated by admin</h2><p class="hint" style="margin:0 0 10px">The admin published these lists.</p>'
    + items.map(g => '<div style="padding:8px 0;border-top:1px solid var(--line)"><b>' + E(g.b) + '</b> - Semester ' + g.s + '<br><span class="hint">' + (g.t === 'Removed' ? 'Removed from the list' : g.n + ' students') + ' - ' + g.t + '</span></div>').join('')
    + '<button class="btn primary" id="rosterPopOk" type="button" style="width:100%;margin-top:14px">OK</button></div>';
  document.body.appendChild(o);
  q('#rosterPopOk', o).onclick = () => { put(PK, null); o.remove(); };
}
function summary(j){
  const m = new Map(), cmp = (a, b) => String(a).localeCompare(String(b), undefined, {numeric: true});
  (j.students || []).forEach(x => { if (!x || !x.branch || !+x.sem) return; const k = x.branch + '|' + x.sem; if (!m.has(k)) m.set(k, {b: x.branch, s: +x.sem, r: []}); m.get(k).r.push(String(x.roll)); });
  return Array.from(m.values()).sort((a, b) => a.b.localeCompare(b.b) || a.s - b.s).map(g => { g.r.sort(cmp); return {b: g.b, s: g.s, n: g.r.length, lo: g.r[0], hi: g.r[g.r.length - 1]}; });
}
function paintCard(msg, bad){
  if (msg !== undefined){ note = msg || ''; noteBad = !!bad; }
  const c = q('#rosterCard'); if (!c) return;
  const i = get(IK, {});
  q('#rosterInfo', c).textContent = i.at ? 'Last updated ' + when(i.at) + ' - ' + i.n + ' students from admin' : 'Not updated yet.';
  const L = q('#rosterList', c), gr = (get(GRK, {}).g || []);
  L.innerHTML = gr.map(g => '<div style="padding:8px 0;border-top:1px solid var(--line)"><b>' + E(g.b) + '</b> - Semester ' + g.s + '<br><span class="hint">' + g.n + ' students - Roll ' + E(g.lo) + (g.n > 1 ? ' to ' + E(g.hi) : '') + '</span></div>').join('');
  const m = q('#rosterMsg', c); m.textContent = note; m.style.color = noteBad ? 'var(--bad)' : 'var(--muted)';
}
function inject(){
  const v = q('#view'); if (!v || !v.querySelector('#impFile') || v.querySelector('#rosterCard')) return;
  const c = document.createElement('div'); c.className = 'card'; c.id = 'rosterCard';
  c.innerHTML = '<h2>Students from admin</h2><p class="hint" id="rosterInfo"></p><div id="rosterList"></div><button class="btn primary" id="rosterBtn" type="button" style="width:100%">Update students</button><p class="hint" id="rosterMsg" style="margin-top:8px"></p>';
  const sub = v.querySelector('.page-sub'); if (sub) sub.after(c); else v.prepend(c);
  q('#rosterBtn', c).onclick = () => sync(true); paintCard();
}
new MutationObserver(inject).observe(q('#view'), {childList: true}); inject();
/* teachers do not need to see the client ID the admin sent */
function hideGid(){ try { if (!get('attendly.gcidAdmin', false)) return; const g = q('#gcid'), l = g && g.closest('label'); if (l && l.style.display !== 'none') l.style.display = 'none'; } catch(e){} }
new MutationObserver(hideGid).observe(q('#view'), {childList: true, subtree: true}); hideGid();
setTimeout(() => { lastAuto = Date.now(); sync(false); popWhenReady(); }, 4000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - lastAuto > 10 * 60 * 1000){ lastAuto = Date.now(); sync(false); } });

/* ---------- admin side ---------- */
const css = document.createElement('style');
css.textContent = '#adm{position:fixed;inset:0;z-index:70;background:var(--bg);overflow:auto;padding:calc(12px + env(safe-area-inset-top,0px)) 16px 40px}#adm[hidden]{display:none}'
  + '#adm .wrap{max-width:560px;margin:0 auto}#adm .top{display:flex;align-items:center;gap:8px;margin-bottom:12px}#adm .top b{flex:1;font-size:20px}'
  + '#adm input[type=text],#adm input[type=password],#adm input[type=number],#adm select{width:100%;height:42px;border-radius:9px;border:1px solid var(--line);background:var(--surface2);padding:0 10px}'
  + '#adm .g{display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--line)}#adm .g div{flex:1}#adm ol{margin:8px 0 0;padding-left:22px;font-size:14px;line-height:1.6}'
  + '#adm .msg{margin-top:8px;font-size:14px;line-height:1.4}#adm .row2{display:flex;gap:8px}#adm .row2>*{flex:1}';
document.head.appendChild(css);
const adm = document.createElement('div'); adm.id = 'adm'; adm.hidden = true; document.body.appendChild(adm);
const close = () => { adm.hidden = true; adm.innerHTML = ''; };
const setMsg = (id, t, bad) => { const m = q(id, adm); if (m){ m.textContent = t; m.style.color = bad ? 'var(--bad)' : 'var(--muted)'; } };

let taps = 0, tt = 0;
document.addEventListener('click', e => {
  const d = e.target.closest && e.target.closest('.dev'); if (!d || !q('#view').contains(d)) return;
  const n = Date.now(); taps = n - tt > 2500 ? 1 : taps + 1; tt = n; if (taps >= 7){ taps = 0; gate(); }
});

function gate(){
  const cfg = get(AK, {}), first = !cfg.hash; adm.hidden = false;
  adm.innerHTML = '<div class="wrap"><div class="top"><b>Admin</b><button class="btn" id="aX" type="button">Close</button></div><div class="card">'
    + '<h2>' + (first ? 'Set an admin PIN' : 'Enter admin PIN') + '</h2><p class="hint">' + (first ? 'Only you should know this PIN. It is separate from the app PIN.' : 'Admin controls are locked.') + '</p>'
    + '<label class="f">PIN<input id="aP" type="password" inputmode="numeric" autocomplete="off"></label>'
    + (first ? '<label class="f" style="margin-top:8px">Repeat PIN<input id="aP2" type="password" inputmode="numeric" autocomplete="off"></label>' : '')
    + '<button class="btn primary" id="aGo" type="button" style="width:100%;margin-top:10px">' + (first ? 'Save PIN' : 'Open') + '</button><div class="msg" id="aMsg"></div></div></div>';
  q('#aX', adm).onclick = close;
  q('#aGo', adm).onclick = async () => {
    const p = q('#aP', adm).value.trim();
    if (first){
      if (p.length < 4) return setMsg('#aMsg', 'Use at least 4 digits.', true);
      if (p !== q('#aP2', adm).value.trim()) return setMsg('#aMsg', 'The two PINs are different.', true);
      const salt = Math.random().toString(36).slice(2) + Date.now().toString(36);
      put(AK, Object.assign(cfg, {salt, hash: await hashPin(p, salt)})); main();
    } else if (await hashPin(p, cfg.salt) === cfg.hash) main();
    else setMsg('#aMsg', 'Wrong PIN.', true);
  };
}

const groups = () => {
  const m = new Map();
  (get(RK, {students: []}).students || []).forEach(s => { const k = s.branch + '|' + s.sem; m.set(k, (m.get(k) || {branch: s.branch, sem: s.sem, n: 0})); m.get(k).n++; });
  return Array.from(m.values()).sort((a, b) => a.branch.localeCompare(b.branch) || a.sem - b.sem);
};
function main(){
  const cfg = get(AK, {}), ros = get(RK, {students: []}), gs = groups(), total = (ros.students || []).length;
  adm.hidden = false;
  adm.innerHTML = '<div class="wrap"><div class="top"><b>Admin</b><button class="btn" id="aX" type="button">Close</button></div>'
    + '<div class="card"><h2>Student list</h2>' + (gs.length ? gs.map((g, i) => '<div class="g"><div><b>' + E(g.branch) + '</b> - Semester ' + g.sem + '<br><span class="hint">' + g.n + ' students</span></div><button class="btn sm danger" data-del="' + i + '" type="button">Delete</button></div>').join('') + '<p class="hint" style="margin-top:8px">' + total + ' students in total.</p>' : '<p class="hint">Nothing added yet.</p>') + '</div>'
    + '<div class="card"><h2>Add students</h2><label class="f">Branch<input id="aBr" type="text" list="aBrs" placeholder="Branch name"><datalist id="aBrs">' + Array.from(new Set(gs.map(g => g.branch))).map(b => '<option value="' + E(b) + '">').join('') + '</datalist></label>'
    + '<label class="f" style="margin-top:8px">Semester<select id="aSem">' + [1, 2, 3, 4, 5, 6, 7, 8].map(n => '<option value="' + n + '">' + n + '</option>').join('') + '</select></label>'
    + '<label class="f" style="margin-top:8px">Excel or CSV file<input id="aFile" type="file" accept=".xlsx,.xls,.csv"></label><div id="aPrev"></div>'
    + '<p class="hint" style="margin-top:8px">Adding a file for a branch and semester that is already in the list replaces that list.</p></div>'
    + '<div class="card"><h2>Publish</h2><p class="hint">Sends the list to every teacher. Their apps pick it up when opened, or when they tap Update students.</p>'
    + '<button class="btn primary" id="aPub" type="button" style="width:100%">Publish to all apps</button><div class="msg" id="aPubMsg"></div></div>'
    + '<div class="card"><h2>GitHub connection</h2><label class="f">Repository<input id="aRepo" type="text" placeholder="owner/name" value="' + E(cfg.repo || repoName) + '"></label>'
    + '<label class="f" style="margin-top:8px">Token<input id="aTok" type="password" autocomplete="off" placeholder="' + (cfg.token ? 'Saved. Paste to replace' : 'Paste token') + '"></label>'
    + '<button class="btn" id="aSave" type="button" style="width:100%;margin-top:8px">Save connection</button><div class="msg" id="aSaveMsg"></div>'
    + '<ol><li>Open github.com/settings/personal-access-tokens/new</li><li>Name it Attendly, set the longest expiry</li><li>Repository access: Only select repositories, choose this repo</li><li>Permissions, Repository: Contents, set to Read and write</li><li>Tap Generate token and copy it</li><li>Paste it above and tap Save connection</li></ol></div>'
    + '<div class="card"><h2>Google Drive for teachers</h2><p class="hint">Paste the Google client ID once. It goes to every teacher with the student list, so they only tap Connect Google Drive.</p>'
    + '<label class="f">Google client ID<input id="aGid" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="xxxx.apps.googleusercontent.com" value="' + E(cfg.gcid || get(GK, '') || '') + '"></label>'
    + '<button class="btn" id="aGsave" type="button" style="width:100%;margin-top:8px">Save client ID</button><div class="msg" id="aGmsg"></div></div></div>';
  q('#aX', adm).onclick = close;
  adm.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
    if (b.dataset.sure !== '1'){ b.dataset.sure = '1'; b.textContent = 'Tap again'; setTimeout(() => { b.dataset.sure = ''; b.textContent = 'Delete'; }, 2500); return; }
    const g = gs[+b.dataset.del], r = get(RK, {students: []});
    r.students = r.students.filter(s => !(s.branch === g.branch && +s.sem === +g.sem)); put(RK, r); main();
  });
  q('#aFile', adm).onchange = onFile;
  q('#aSave', adm).onclick = () => {
    const c = get(AK, {}), rp = q('#aRepo', adm).value.trim(), t = q('#aTok', adm).value.trim();
    if (!/^[\w.-]+\/[\w.-]+$/.test(rp)) return setMsg('#aSaveMsg', 'Write the repository as owner/name.', true);
    c.repo = rp; if (t) c.token = t; put(AK, c); q('#aTok', adm).value = ''; setMsg('#aSaveMsg', 'Saved.');
  };
  q('#aPub', adm).onclick = publish;
  q('#aGsave', adm).onclick = () => {
    const g = q('#aGid', adm).value.trim(), c = get(AK, {});
    if (g && !/^[\w.-]+\.apps\.googleusercontent\.com$/.test(g)) return setMsg('#aGmsg', 'That does not look like a client ID. It ends with .apps.googleusercontent.com', true);
    c.gcid = g; put(AK, c); if (g) put(GK, g); setMsg('#aGmsg', g ? 'Saved. Tap Publish to send it to teachers.' : 'Cleared.');
  };
}

let rows = null;
async function onFile(e){
  const f = e.target.files[0], box = q('#aPrev', adm); rows = null; if (!f) return;
  box.innerHTML = '<p class="hint">Reading file...</p>';
  try {
    await loadXLSX();
    const wb = XLSX.read(await f.arrayBuffer(), {type: 'array'});
    const list = parseSheet(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], {header: 1, defval: ''}));
    if (!list.length){ box.innerHTML = '<p class="hint" style="color:var(--bad)">No students found. The sheet needs a Name column.</p>'; return; }
    rows = list;
    box.innerHTML = '<div style="margin-top:8px"><span class="badge ok">' + list.length + ' students found</span><p class="hint">' + list.slice(0, 3).map(s => E(s.roll + ' ' + s.name)).join(', ') + (list.length > 3 ? '...' : '') + '</p>'
      + '<button class="btn primary" id="aAdd" type="button" style="width:100%">Add to list</button></div>';
    q('#aAdd', adm).onclick = addRows;
  } catch(err){ box.innerHTML = '<p class="hint" style="color:var(--bad)">Could not read this file.</p>'; }
}
function addRows(){
  const br = q('#aBr', adm).value.trim(), sem = +q('#aSem', adm).value;
  if (!br) return say('Write the branch name');
  if (!rows || !rows.length) return;
  const r = get(RK, {students: []}); const low = br.toLowerCase();
  const name = (r.students.find(s => s.branch.toLowerCase() === low) || {branch: br}).branch;
  r.students = r.students.filter(s => !(s.branch.toLowerCase() === low && +s.sem === sem));
  rows.forEach(x => r.students.push({roll: String(x.roll), name: x.name, cat: x.cat || '', branch: name, sem}));
  put(RK, r); rows = null; say(name + ', Semester ' + sem + ' added'); main();
}

const b64 = s => { const u = new TextEncoder().encode(s); let bin = ''; for (let i = 0; i < u.length; i += 8192) bin += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(bin); };
let pubBusy = false;
async function publish(){
  if (pubBusy) return; const cfg = get(AK, {}), ros = get(RK, {students: []}), rp = cfg.repo || await repo();
  if (!(ros.students || []).length) return setMsg('#aPubMsg', 'Add students first.', true);
  if (!rp || !cfg.token) return setMsg('#aPubMsg', 'Save the GitHub connection first (repository and token).', true);
  pubBusy = true; setMsg('#aPubMsg', 'Publishing...');
  const doc = {v: 1, rev: Date.now(), updated: new Date().toISOString(), branches: Array.from(new Set(ros.students.map(s => s.branch))), students: ros.students};
  if (cfg.gcid) doc.gcid = cfg.gcid;
  const url = 'https://api.github.com/repos/' + rp + '/contents/roster.json';
  const H = {'Authorization': 'Bearer ' + cfg.token, 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json'};
  const fail = s => s === 401 ? 'GitHub did not accept the token. Make a new one and save it.' : (s === 403 || s === 404) ? 'The token cannot write to this repo. It needs Contents: Read and write for this repository.' : 'GitHub said ' + s + '. Try again.';
  try {
    for (let t = 0; t < 2; t++){
      const g = await http(url, 'GET', H); let sha;
      if (g.status === 200) sha = JSON.parse(g.text).sha; else if (g.status !== 404) return setMsg('#aPubMsg', fail(g.status), true);
      const p = await http(url, 'PUT', H, JSON.stringify({message: 'Update student list', content: b64(JSON.stringify(doc)), sha}));
      if (p.status === 200 || p.status === 201){ watchNative(rp, doc.rev); return setMsg('#aPubMsg', 'Published ' + doc.students.length + ' students at ' + when(Date.now()) + '.'); }
      if (p.status !== 409 && p.status !== 422) return setMsg('#aPubMsg', fail(p.status), true);
    }
    setMsg('#aPubMsg', 'GitHub is busy. Tap Publish again.', true);
  } catch(e){ setMsg('#aPubMsg', 'No internet or GitHub could not be reached.', true); }
  finally { pubBusy = false; }
}
}
})();
