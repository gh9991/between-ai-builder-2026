// Shared stage for the company page: data helpers, renderer, camera, labels, people list, time bar.
// Each file in views/ is one design and follows the contract described in README.md. The data comes from the live
// company database through db/serve_users.py (/company/api/...); three.js and characters.js are served from work-memory/.
import * as THREE from './vendor/three.module.js';
import { createCharacter } from './characters.js';
import { accessAction, exportNotice, grantsPanel } from './views/access.js';
import { lang, t, pl, switchLang } from './views/lang.js';
import tools from './views/tools.js';

const EPOCH = Date.UTC(2025, 8, 1), LAST = 394;
const dayOf = (s) => Math.round((Date.parse(s.slice(0, 10) + 'T00:00:00Z') - EPOCH) / 864e5);
const dateOf = (d) => new Date(EPOCH + d * 864e5).toISOString().slice(0, 10);
const api = (path, body) => fetch('api/' + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {})
  .then(async (r) => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(t(j.error, j.error_en || j.error) || `${r.status} ${r.statusText}`); return j; });
const q = new URLSearchParams(location.search), day0 = Math.min(LAST, Math.max(30, +(q.get('day') || LAST) || LAST));
// ?embed=1: the page sits in a frame inside the product page, so its own top bar is hidden; KEEP carries these switches across address changes.
if (q.has('embed')) document.documentElement.classList.add('embed');
const KEEP = ['only', 'embed', 'me'].filter((k) => q.has(k)).map((k) => `&${k}=${encodeURIComponent(q.get(k))}`).join('');
// ---------- page chrome in the chosen language; the 中 / EN switch reloads, keeping view, day and person ----------
document.documentElement.lang = t('zh', 'en');
document.title = t('Between · 公司数据库', 'Between · Company database');
document.getElementById('brand').innerHTML = `<b>BETWEEN</b> · ${t('公司数据库', 'Company database')}`;
document.getElementById('play').textContent = t('▶ 回放', '▶ Replay');
document.getElementById('lang').innerHTML = [['zh', '中', '中文'], ['en', 'EN', 'English']].map(([k, n, title]) =>
  `<button data-lang="${k}" lang="${k}" title="${title}" aria-pressed="${k === lang}" class="${k === lang ? 'on' : ''}">${n}</button>`).join('');
document.getElementById('lang').addEventListener('click', (e) => { const b = e.target.closest('button');
  if (!b || b.dataset.lang === lang) return; let keep;
  try { keep = { view: state.page || state.view, day: state.day === LAST ? null : state.day, sel: state.sel }; } catch { keep = { view: q.get('view'), day: q.get('day'), sel: q.get('sel') }; }  // still loading
  switchLang(b.dataset.lang, keep); });

const D = await api('data?day=' + dateOf(day0));
const VIEW_IDS = ['a1', 'a2', 'a3', 'a4', 'a5', 'b1', 'b2', 'b3', 'b4', 'b5', 'c1', 'c2', 'c3', 'c4', 'c5'];
const GROUPS = { a: t('全局 · 一个库，九个视角', 'Company · one store'), b: t('个人 · 时间线与记录类型', 'People · over time'),
  c: t('项目 · 聚合与可见范围', 'Projects · access') };
// Views kept but taken off the tab bar: they open from the small spare menu ("More views") at the top right.
const SPARE = ['a3', 'a5', 'b3', 'b4', 'c5'];

// ---------- data ----------
const users = D.users, uidx = Object.fromEntries(users.map((u, i) => [u.id, i]));
const zh = { 'Architect': '建筑师', 'Senior Associate': '高级主管', 'Principal': '主持人', 'Architectural Assistant': '建筑助理', 'Designer': '设计师（三维与效果图）' };
const fmt = (n) => n.toLocaleString('en-US');
users.forEach((u) => { u.join = dayOf(u.joined); u.roleName = t(zh[u.role] || u.role, u.role); });
// six families of record, in the product's own channel colours
const FAMILY = [
  { key: 'chat', name: t('群聊与私聊', 'Chats'), color: 0x8B8CF0, kinds: ['chat'] },
  { key: 'mail', name: t('邮件', 'Email'), color: 0x6FB1FF, kinds: ['email'] },
  { key: 'meet', name: t('会议与日历', 'Meetings & calendar'), color: 0xFF7A6B, kinds: ['meeting', 'calendar'] },
  { key: 'file', name: t('文件与图纸', 'Files & drawings'), color: 0xE9EEF8, kinds: ['document'] },
  { key: 'task', name: t('任务进展', 'Task updates'), color: 0x7BE0A6, kinds: ['task_update'] },
  { key: 'self', name: t('个人记录（仅本人）', 'Work notes (private)'), color: 0xFFD08A, kinds: ['journal', 'note', 'weekly_report'] }];
const famOfKind = D.kinds.map((k) => FAMILY.findIndex((f) => f.kinds.includes(k)));
const css = (c) => '#' + c.toString(16).padStart(6, '0');
// acc: what each user may see of each project on accDay, as db/access.py answers it (views/access.js reads it).
const state = { view: 'a1', day: day0, sel: null, acc: D.access, accDay: D.day, exports: D.exports, exportUser: null, openCards: new Set() };

// ---------- stage ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(); scene.fog = new THREE.FogExp2(0, .012);
const camera = new THREE.PerspectiveCamera(38, 1, .1, 600);
const hemi = new THREE.HemisphereLight(); scene.add(hemi);
const key = new THREE.DirectionalLight(0xFFF1DC, 1.5); key.position.set(-10, 20, 12); scene.add(key);
key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 70 }); key.shadow.bias = -.0005;
const rim = new THREE.DirectionalLight(0x6FB1FF, .5); rim.position.set(10, 6, -12); scene.add(rim);
const stars = (() => { const n = 1400, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const r = 90 + Math.random() * 90, a = Math.random() * Math.PI * 2, b = Math.acos(2 * Math.random() - 1);
    pos.set([r * Math.sin(b) * Math.cos(a), r * Math.cos(b) * .7 + 10, r * Math.sin(b) * Math.sin(a)], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xbfd0ff, size: .35, transparent: true, opacity: .55, fog: false })); scene.add(p); return p; })();
// Three looks. A view names one in `theme`.
const THEMES = {
  dark: { cls: '', bg: 0x04060D, fog: .012, sky: 0xC8D8FF, ground: 0x141a2a, hemi: 1.25, key: 1.5, rim: .5, stars: true, shadow: false },
  light: { cls: 'light', bg: 0xE9E4D8, fog: .006, sky: 0xffffff, ground: 0xB9A98A, hemi: 1.5, key: 2.3, rim: 0, stars: false, shadow: true },
  blue: { cls: 'blue', bg: 0x0B2B57, fog: .004, sky: 0xffffff, ground: 0x0B2B57, hemi: 1.6, key: .6, rim: 0, stars: false, shadow: false },
  dusk: { cls: '', bg: 0x2a1b4d, grad: ['#0b0f2e', '#2a1b4d', '#7a3b6b'], fog: .004, sky: 0xd9c8ff, ground: 0x3a1f4a, hemi: 1.5, key: 1.2, rim: .7, stars: true, shadow: false },
  dawn: { cls: 'light', bg: 0xf6dcc4, grad: ['#bfd9e6', '#f3e3cf', '#f6c9a4'], fog: .003, sky: 0xffffff, ground: 0xe0b08a, hemi: 1.5, key: 2.4, rim: 0, stars: false, shadow: true },
  ink: { cls: 'light', bg: 0xF1ECDF, fog: 0, sky: 0xffffff, ground: 0xd8d2c2, hemi: 2.1, key: .7, rim: 0, stars: false, shadow: true } };
const flat = new THREE.Color(), gradients = {};
function gradient(stops) { const k = stops.join(); if (gradients[k]) return gradients[k]; const cv = document.createElement('canvas'); cv.width = 4; cv.height = 256; const x = cv.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s)); x.fillStyle = g; x.fillRect(0, 0, 4, 256); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return gradients[k] = t; }
function applyTheme(name) { const t = THEMES[name] || THEMES.dark; document.body.className = t.cls;
  scene.background = t.grad ? gradient(t.grad) : flat.setHex(t.bg); scene.fog.color.setHex(t.bg); scene.fog.density = t.fog; document.documentElement.style.setProperty('--bg', css(t.bg));
  hemi.color.setHex(t.sky); hemi.groundColor.setHex(t.ground); hemi.intensity = t.hemi; key.intensity = t.key; rim.intensity = t.rim; key.castShadow = t.shadow; stars.visible = t.stars; }

// ---------- helpers given to views ----------
function dotTexture() { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.35, 'rgba(255,255,255,.75)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); }
const lineMat = (color, opacity) => new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
const ringMesh = (r, color, opacity, tube = .02) => { const m = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 8, 96), new THREE.MeshBasicMaterial({ color, transparent: true, opacity })); m.rotation.x = Math.PI / 2; return m; };
function floorDisc(group, r, color = 0x0B1020, edge = 0xFFD08A) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 96), new THREE.MeshStandardMaterial({ color, roughness: .95, metalness: .1 }));
  m.rotation.x = -Math.PI / 2; m.position.y = -.03; m.receiveShadow = true; group.add(m); group.add(ringMesh(r, edge, .25)); return m; }
const labelBox = document.getElementById('labels'); const labels = [];
function makeLabel(view, pos, cls = '') { const el = document.createElement('div'); el.className = 'lb ' + cls; labelBox.append(el);
  const l = { view, pos, el, cls, set(html, extra = '') { if (l.html !== html) { l.html = html; el.innerHTML = html; } const c = 'lb ' + cls + ' ' + extra; if (el.className !== c) el.className = c; return l; } }; labels.push(l); return l; }
// One of the product's own characters. Returns {group, ring}; the ring turns gold when selected (see setRing).
function person(group, u, { seated = false, x = 0, z = 0, face = 0, scale = 1 } = {}) {
  const type = u.id === 'pai' ? 'skip_manager' : /Senior/.test(u.role) ? 'manager' : 'colleague';
  const c = createCharacter(group, { id: u.id, name: u.name, role: u.role, relationship: { type } }, null, { seated });
  c.group.position.set(x, 0, z); c.group.rotation.y = face; c.group.scale.setScalar(scale); c.ring.material = new THREE.MeshBasicMaterial({ color: 0xf9faf2 }); return c; }
const setRing = (c, on) => c.ring.material.color.setHex(on ? 0xFFD08A : 0xf9faf2);
const fact = (a, b) => `<div class="fact"><span>${a}</span><b>${b}</b></div>`;
const legend = () => `<h4>${t('记录类型', 'Kinds of record')}</h4><div class="legend">${FAMILY.map((f) => `<span><i style="background:${css(f.color)}"></i>${f.name}</span>`).join('')}</div>`;
const seenBy = (rec, i) => rec[3] >> i & 1;
const ctx = { THREE, D, users, uidx, FAMILY, famOfKind, state, LAST, dayOf, dateOf, fmt, css, fact, legend, seenBy, lang, t, pl, camera,
  dotTexture, lineMat, ringMesh, floorDisc, person, setRing, label: null, api, changed };

// ---------- access from the server: one request at a time, cached per day; refetched after every change ----------
const accCache = new Map(); let accBusy = false;
function wantAccess() { const d = dateOf(state.day); if (state.view[0] !== 'c' || state.accDay === d || accBusy) return;
  if (accCache.has(d)) return setAccess(accCache.get(d));
  accBusy = true; api('access?day=' + d).then((r) => { accCache.set(r.day, r); accBusy = false; setAccess(r); }).catch((e) => { accBusy = false; console.warn('access', e); }); }
function setAccess(r) { Object.assign(state, { acc: r.access, accDay: r.day }); D.grants = r.grants; D.acting_admin = r.acting_admin; refresh(); }
function changed(r) { accCache.clear(); state.accDay = null; if (r.export) { state.exportUser = r.export.user; state.exports = { ...state.exports, [r.export.user]: r.export }; pollExports(); }
  if (r.grant) state.openCards.add(r.grant.id); refresh(); }
function pollExports() { api('exports').then((x) => { state.exports = x; refresh(); const st = x[state.exportUser];
  if (!st || st.state === 'queued' || st.state === 'running') setTimeout(pollExports, 400); }).catch(() => setTimeout(pollExports, 1500)); }

// ---------- views ----------
const views = {}, built = {};
for (const id of VIEW_IDS) { try { views[id] = (await import(`./views/${id}.js`)).default; } catch (e) { console.warn('view', id, 'not available:', e.message); } }
const order = VIEW_IDS.filter((id) => views[id]);
function ensure(id) { if (built[id]) return built[id]; const group = new THREE.Group(); scene.add(group);
  views[id].build({ ...ctx, label: (pos, cls) => makeLabel(id, pos, cls) }, group); return built[id] = group; }

function stats() { const { day, sel } = state, si = sel ? uidx[sel] : -1; let stored = 0; const mine = users.map(() => 0), shared = users.map(() => 0);
  for (const r of D.recs) { if (r[0] > day) continue; stored++; for (let k = 0; k < users.length; k++) if (seenBy(r, k)) { mine[k]++; if (si >= 0 && k !== si && seenBy(r, si)) shared[k]++; } }
  return { day, sel, si, su: si >= 0 ? users[si] : null, stored, mine, shared, month: D.months.indexOf(dateOf(day).slice(0, 7)), monthPart: Math.min(1, new Date(EPOCH + day * 864e5).getUTCDate() / 30) }; }
function refresh() {
  const v = views[state.view], s = stats(); ensure(state.view);
  for (const id in built) built[id].visible = id === state.view && state.page !== 'tools';
  if (state.page === 'tools') tools.update(s);
  document.getElementById('date').textContent = dateOf(state.day); document.getElementById('count').textContent = t(fmt(s.stored) + ' 条记录', `${fmt(s.stored)} ${pl(s.stored, 'record')}`);
  v.update(s);
  document.getElementById('who').innerHTML = `<button data-u="" class="${state.sel ? '' : 'on'}"><i></i>${t('全公司', 'Everyone')}<small>${(n => t(`${n} 人`, `${n} ${pl(n, 'person', 'people')}`))(users.filter((u) => u.join <= state.day).length)}</small></button>` +
    users.map((u, k) => `<button data-u="${u.id}" class="${state.sel === u.id ? 'on' : ''}${u.join > state.day ? ' off' : ''}"><i></i>${u.name}<small>${u.join > state.day ? t('未入职', 'not yet') : fmt(s.mine[k])}</small></button>`).join('');
  const asUser = s.su ? `<a class="as" href="/u/${s.sel}/" target="_blank">${t(`以 ${s.su.name} 的身份打开 Between`, `Open Between as ${s.su.name}`)} ↗</a>` : '';
  document.getElementById('panel').innerHTML = `<h2>${v.name}</h2><p class="idea">${v.idea}</p>${exportNotice(ctx)}${asUser}` + v.panel(s) + (state.view[0] === 'c' && !s.su ? grantsPanel(ctx, s) : '');
  wantAccess();
}
// ---------- camera: drag to orbit, wheel to zoom ----------
const cam = { t: new THREE.Vector3(), r: 30, th: 0, ph: 1, fov: 38 }, goal = { t: new THREE.Vector3(), r: 30, th: 0, ph: 1, fov: 38 };
// "Reading data": not a 3D view but a plain page listing the readers that bring real software's data into the store.
const READERS = [
  [t('邮件 · Gmail', 'Email · Gmail'), 'doing', t('正在开发', 'In development'), t('读 Google 的标准邮件导出文件。把 583 封编写邮件转成九个邮箱再读回，内容、往来关系和收件记录全部一致。还没有用真实邮箱试过。', 'Reads Google\'s standard mail export. 583 authored emails were turned into nine mailboxes and read back with content, threads and receipts all matching. Not yet tried on a real mailbox.')],
  [t('邮件 · Outlook', 'Email · Outlook'), 'next', t('下一个', 'Next'), t('复用同一套写入部分，只新写读取。', 'Reuses the same writer; only the reading part is new.')],
  [t('文件夹目录', 'Folder listing'), 'next', t('计划中', 'Planned'), t('项目文件夹的结构：有哪些文件、放在哪里、什么时候改过。', 'The structure of the project folders: which files exist, where they sit and when they changed.')],
  [t('工作文件', 'Work files'), 'next', t('计划中', 'Planned'), t('提取多模态文件里的文字和数据，不同类型的文件会有不同的阅读和提取逻辑。', 'Extracts the text and data inside multimodal files; each type of file has its own way of being read and extracted.')],
  [t('日历', 'Calendar'), 'next', t('计划中', 'Planned'), t('有标准格式。', 'Has a standard format.')],
  [t('任务表', 'Task sheet'), 'next', t('计划中', 'Planned'), t('很多事务所用 Excel，要看实际情况。', 'Many practices use Excel; depends on the firm.')],
  [t('群聊', 'Group chat'), 'next', t('最后', 'Last'), t('各软件差别最大，也最涉及私人对话。', 'Differs most between tools and touches private conversation most.')],
  [t('会议录音与视频', 'Meeting audio and video'), 'next', t('计划中', 'Planned'), t('转成文字，提取重要信息。', 'Transcribed to text, with the important information extracted.')]];
// "Questions": what we want to ask the mentor.
const ASKS = [
  [t('会议录音', 'Meeting recordings'), t('我们想把会议录音转成文字。在 Google Cloud 上用什么做最好？', 'We want to turn meeting recordings into text. What is the best way to do that on Google Cloud?')],
  [t('应用场景', 'Where it fits'), t('我们从员工离职交接出发。有了全公司的工作记录之后，您认为还有哪些场景最能用上这些功能？', 'We started from handover when an employee leaves. With a whole company\'s work records in one place, which other situations do you think would make the best use of this?')],
  [t('决赛的评价标准', 'Judging in the final'), t('决赛时评价团队的标准有哪些？', 'For the final, what are the judging criteria?')],
  [t('我们该加强哪里', 'Where to improve'), t('按这些标准，您觉得我们的产品最需要在哪些方面加强？', 'Based on that, where do you think we should improve most?')],
  [t('建议和意见', 'Advice and feedback'), t('能否对我们的产品给出一些建议和意见？', 'Could you give us some advice and feedback on our product?')]];
const PAGES = { read: t('读入数据', 'Reading data'), tools: t('新工具', 'New tools'), ask: t('问题', 'Questions') };
// "New tools" is not a table: views/tools.js draws the two tools themselves, in HTML with the 3D characters behind.
let toolsGroup = null;
function setPage(key) { const was = state.page, tool = key === 'tools'; state.page = key;
  const box = document.getElementById('reading'); box.hidden = !key || tool;
  if (tool || was === 'tools') { if (tool && !toolsGroup) { toolsGroup = new THREE.Group(); scene.add(toolsGroup); tools.build(ctx, toolsGroup); }
    const v = tool ? tools : views[state.view], c = v.camera; Object.assign(goal, { r: c.r, th: c.th, ph: c.ph, fov: c.fov || 38 }); goal.t.set(...c.t); applyTheme(tool ? 'dark' : v.theme);
    for (const id in built) built[id].visible = !tool && id === state.view; tools.show(tool); if (tool) tools.update(stats()); }
  document.body.classList.toggle('reading', !!key && !tool); document.body.classList.toggle('toolpage', tool);   // after applyTheme, which resets the body's classes
  if (!key) return;
  if (key === 'read') box.innerHTML = `<h2>${t('从真实软件读入数据', 'Reading data in from real software')}</h2><p>${t('让整个工具对企业来说成为闭环。企业继续使用现有的工作软件，数据由读入工具自动进入 Between。', 'This closes the loop for a company. It keeps using the work software it already has, and the readers bring its data into Between automatically.')}</p><table><thead><tr><th>${t('来源', 'Source')}</th><th>${t('状态', 'Status')}</th><th>${t('说明', 'Notes')}</th></tr></thead><tbody>` +
    READERS.map(([name, cls, status, note]) => `<tr><td>${name}</td><td><span class="tag ${cls}">${status}</span></td><td>${note}</td></tr>`).join('') + '</tbody></table>';
  else if (key === 'ask') box.innerHTML = `<h2>${t('想请教导师的问题', 'Questions for our mentor')}</h2><ol class="asks">` + ASKS.map(([name, text]) => `<li><b>${name}</b>${text}</li>`).join('') + '</ol>';
  document.querySelectorAll('#groups button').forEach((b) => b.classList.toggle('on', b.dataset.g === key));
  history.replaceState(null, '', '?view=' + key + (lang !== 'zh' || q.has('lang') ? `&lang=${lang}` : '') + KEEP); }
function setView(id) { if (!views[id]) id = order[0]; state.view = id; setPage(null); const v = views[id], c = v.camera;
  Object.assign(goal, { r: c.r, th: c.th, ph: c.ph, fov: c.fov || 38 }); goal.t.set(...c.t); applyTheme(v.theme);
  const g = id[0];
  document.getElementById('groups').innerHTML = Object.entries(GROUPS).map(([k, n]) => `<button data-g="${k}" class="${k === g ? 'on' : ''}">${n}</button>`).join('') + Object.entries(PAGES).map(([k, n]) => `<button data-g="${k}">${n}</button>`).join('');
  document.getElementById('forms').innerHTML = order.filter((x) => x[0] === g && !SPARE.includes(x)).map((x, i) => `<button data-v="${x}" class="${x === id ? 'on' : ''}">${i + 1} ${views[x].name}</button>`).join('');
  const spare = order.filter((x) => SPARE.includes(x)), box = document.getElementById('spare'); box.hidden = !spare.length;
  box.innerHTML = `<summary>${t('备用', 'More views')} · ${spare.length}</summary>` + spare.map((x) => `<button data-v="${x}" class="${x === id ? 'on' : ''}">${views[x].name}</button>`).join('');
  history.replaceState(null, '', `?view=${id}` + (lang !== 'zh' || q.has('lang') ? `&lang=${lang}` : '')); refresh(); }
let drag = null, moved = 0;
renderer.domElement.addEventListener('pointerdown', (e) => { drag = [e.clientX, e.clientY]; moved = 0; });
addEventListener('pointerup', () => { drag = null; });
addEventListener('pointermove', (e) => { if (!drag || state.page === 'tools') return; const dx = e.clientX - drag[0], dy = e.clientY - drag[1]; moved += Math.abs(dx) + Math.abs(dy);
  goal.th -= dx * .005; goal.ph = Math.min(1.5, Math.max(.2, goal.ph - dy * .004)); drag = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener('wheel', (e) => { e.preventDefault(); if (state.page === 'tools') return; goal.r = Math.min(200, Math.max(8, goal.r * (1 + e.deltaY * .001))); }, { passive: false });
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
renderer.domElement.addEventListener('click', (e) => { if (moved > 6 || state.page === 'tools') return; mouse.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(mouse, camera);
  const hit = ray.intersectObjects(built[state.view].children, true).find((h) => h.object.visible && (h.object.userData.personId || h.object.userData.project));
  if (!hit) return; const d = hit.object.userData;
  if (d.personId) state.sel = state.sel === d.personId ? null : d.personId; else views[state.view].pick?.(d);
  refresh(); });
document.getElementById('groups').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (PAGES[b.dataset.g]) setPage(b.dataset.g); else setView(order.find((x) => x[0] === b.dataset.g)); });
document.getElementById('forms').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setView(b.dataset.v); });
document.getElementById('spare').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { e.currentTarget.open = false; setView(b.dataset.v); } });
document.getElementById('who').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { state.sel = b.dataset.u || null; refresh(); } });
// Panel buttons: data-act (open a project's folders, revoke a grant) is shared by the project views; anything else goes to the view.
document.getElementById('panel').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.act) return accessAction(ctx, d); views[state.view].action?.(d); refresh(); });
document.getElementById('panel').addEventListener('toggle', (e) => { const id = e.target.dataset?.card; if (id) e.target.open ? state.openCards.add(id) : state.openCards.delete(id); }, true);
const slider = document.getElementById('day'); let playing = false;
slider.addEventListener('input', () => { state.day = +slider.value; refresh(); });
document.getElementById('play').addEventListener('click', (e) => { playing = !playing; if (playing && state.day >= LAST) state.day = 30; e.target.textContent = playing ? t('❚❚ 暂停', '❚❚ Pause') : t('▶ 回放', '▶ Replay'); });
function resize() { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

const v3 = new THREE.Vector3(); let last = 0, acc = 0;
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  if (playing) { acc += dt * 45; if (acc >= 1) { state.day = Math.min(LAST, state.day + Math.floor(acc)); acc %= 1; slider.value = state.day; refresh();
    if (state.day >= LAST) { playing = false; document.getElementById('play').textContent = t('▶ 回放', '▶ Replay'); } } }
  const k = 1 - Math.pow(.002, dt); cam.r += (goal.r - cam.r) * k; cam.th += (goal.th - cam.th) * k; cam.ph += (goal.ph - cam.ph) * k; cam.fov += (goal.fov - cam.fov) * k; cam.t.lerp(goal.t, k);
  if (!drag && !playing && !views[state.view].still && state.page !== 'tools') goal.th += dt * .012;
  if (Math.abs(camera.fov - cam.fov) > .01) { camera.fov = cam.fov; camera.updateProjectionMatrix(); }
  camera.position.set(cam.t.x + cam.r * Math.sin(cam.ph) * Math.sin(cam.th), cam.t.y + cam.r * Math.cos(cam.ph), cam.t.z + cam.r * Math.sin(cam.ph) * Math.cos(cam.th));
  camera.lookAt(cam.t); camera.updateMatrixWorld(); views[state.view].tick?.(dt, now / 1000); if (state.page === 'tools') tools.tick(dt, now / 1000);
  renderer.render(scene, camera);
  for (const l of labels) { const show = l.view === state.view; if (show) { v3.copy(l.pos).project(camera); l.el.style.left = (v3.x * .5 + .5) * innerWidth + 'px'; l.el.style.top = (-v3.y * .5 + .5) * innerHeight + 'px'; }
    l.el.style.display = show && v3.z < 1 && !l.hidden ? '' : 'none'; }
  requestAnimationFrame(frame);
}
if (q.get('sel')) state.sel = q.get('sel'); slider.value = state.day;
setView(q.get('view') || 'a1'); if (PAGES[q.get('view')]) setPage(q.get('view')); Object.assign(cam, { r: goal.r, th: goal.th, ph: goal.ph, fov: goal.fov }); cam.t.copy(goal.t); requestAnimationFrame(frame);
