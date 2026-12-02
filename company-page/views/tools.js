// New tools page: the two tools built on the company database, side by side. They do not drive each other.
//   Tool 1 · Tasks: one employee's own side (ui.me), with a switch between two things they do.
//     Receive: a task handed to them arrives as a card; they confirm it and update its progress.
//     Hand out: they write a new task for someone, and see the tasks they have handed out, each waiting to be
//     confirmed or in the state its owner has set.
//   Tool 2 · Company progress: the managers' side. The reporting lines as a tree, each person and team with the share
//     of their recent tasks that is done, and anything stuck standing out. Clicking a person lists their tasks here.
//     Below the tree stand the people of other teams in a lower grade, with the number of tasks they still have open,
//     fewest first, and a click writes a request for their time to their own manager (kept in this tab only).
// The layout is ordinary HTML (#tools). The people are the product's own 3D characters: each one is placed in the
// scene so that it stands exactly on its spot in the HTML, on a disc of light in the colour of its status, and takes
// a pose and a face to match: stuck holds its head and frowns, in progress works on a laptop, done cheers.
// Behind them the scene carries a planet, a horizon and extra stars, kept in place on the screen the same way.
// What is data: the tasks, who owns them, who handed them out, due dates, status changes and reporting lines, as of
// the day on the time bar. What is not: confirming, changing a status and handing out a task here are kept in this
// browser tab only, and so is a short note sent back on a task.
import { t } from './lang.js';

const WINDOW = 30;        // a finished task stays in view for this many days
const NEW_DAYS = 7;       // a task handed out this recently, and not yet confirmed, counts as new
const DIST = 30;          // how far from the camera the characters stand
const HEIGHT = 1.15;      // how tall a character is, in the scene's units
const COLOR = { done: 0x7BE0A6, doing: 0xFFD08A, todo: 0xBFD0FF, stuck: 0xFF7A6B, none: 0x7C8AA5 };
const ROLE_ZH = { 'Principal': '主持人', 'Associate Director': '副总监', 'Senior Associate': '高级主管', 'Architect': '建筑师',
  'Architectural Assistant': '建筑助理', 'Designer': '设计师', 'Senior Architectural Designer': '高级建筑设计师',
  'Studio Manager': '事务所经理', 'Business Development Lead': '业务拓展负责人' };

let c, group, box, D, tasks = [], staff = {}, kids = {}, top = null, spots = [];
const figures = new Map();                                              // spot key -> character
const local = { confirmed: new Set(), status: new Map(), made: 0, notes: new Map(), asks: new Map() };   // asks: person -> { text, day }, a request sent to their manager   // notes: task id -> [[day, text]] sent to whoever handed it out;     // clicks made here; never saved
// ?only=1 or ?only=2 shows one tool on its own (the product page opens Tool 1 this way, in a frame); ?me= is whose side Tool 1 shows.
const Q = new URLSearchParams(location.search), ONLY = Q.get('only');
// ?root=: Tool 2 opens on this manager's team and does not go above them (the product opens it this way for a manager).
const ROOT = Q.get('root');
const ui = { me: Q.get('me') || 'grace', side: 'in', focus: null, details: false, sent: null, draft: { text: '', to: '', project: '', due: '', note: '' },   // Tool 1
  root: null, mode: 'tree', who: null, open: null, ask: null, askText: '', day: 0, done: false, shut: true, compose: false };          // shut, compose: Tool 1 opens as lists; a task opens into the card, and the new task form opens, when clicked                                                                        // Tool 2

const LABEL = { done: () => t('已完成', 'Done'), doing: () => t('进行中', 'In progress'), todo: () => t('没开始', 'Not started'),
  stuck: () => t('卡住', 'Stuck'), none: () => t('无任务', 'No tasks') };
const first = (id) => (D.people[id] || staff[id]?.name || id).split(' ')[0];
const roleOf = (id) => { const r = staff[id]?.role || ''; return t(ROLE_ZH[r] || r, r); };
const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const short = (day) => c.dateOf(day).slice(5).replace('-', '/');

// ---------- what a task is on a given day ----------
function stateOf(task, day) {
  if (task.start > day) return null;
  let raw = 'open', at = task.start;
  for (const [d, s] of task.events) { if (d > day) break; raw = s; at = d; }
  const overdue = task.dueDay != null && task.dueDay < day;
  let kind = raw === 'completed' ? 'done' : ['waiting', 'blocked', 'late'].includes(raw) || overdue ? 'stuck' : raw === 'in_progress' ? 'doing' : 'todo';
  let why = raw === 'waiting' ? t('在等别人', 'Waiting on someone') : raw === 'blocked' ? t('被挡住了', 'Blocked') : overdue || raw === 'late' ? t('已过期', 'Overdue') : '';
  if (kind === 'done') why = '';                                                                 // a finished task is not late
  if (local.status.has(task.id)) { kind = local.status.get(task.id); at = day; why = ''; }      // changed here
  if (kind === 'done' && day - at > WINDOW) return null;
  return { kind, at, why };
}
const below = (id) => (kids[id] || []).flatMap((k) => [k, ...below(k)]);
function tally(ids, day) { const n = { done: 0, doing: 0, stuck: 0, total: 0, list: [] };
  for (const task of tasks) { if (!ids.includes(task.owner)) continue; const st = stateOf(task, day); if (!st) continue;
    n[st.kind === 'todo' ? 'doing' : st.kind]++; n.total++; n.list.push({ task, st }); }
  n.kind = !n.total ? 'none' : n.stuck ? 'stuck' : n.doing ? 'doing' : 'done'; n.pct = n.total ? Math.round(n.done / n.total * 100) : 0; return n; }

// Who a person may hand a task to: within a project they are on that day, the project's other members of the same
// grade or a lower one (an architect hands work to the project's other architect, designer and assistant; not upward).
const RANK = { 'Principal': 6, 'Associate Director': 5, 'Senior Associate': 4, 'Architect': 3, 'Senior Architectural Designer': 3, 'Designer': 2, 'Architectural Assistant': 1 };
const rank = (id) => RANK[staff[id]?.role] || 0;
const grade = rank;   // tool2 has a local `rank` of its own
function teams(me, day) { const on = c.dateOf(day), out = {};                       // project name -> who `me` may hand work to there
  for (const p of D.projects || []) { const here = [...new Set(p.members.filter((m) => m.start.slice(0, 10) <= on && (!m.end || m.end.slice(0, 10) >= on)).map((m) => m.id))];
    const under = here.includes(me) ? here.filter((id) => id !== me && rank(id) && rank(id) <= rank(me)) : []; if (under.length) out[p.name] = under; }
  return out; }
// Handed out in the last few days and not yet confirmed or started: the sender sees it as waiting.
const waiting = (task, st, day) => st.kind === 'todo' && !local.confirmed.has(task.id) && day - task.start <= NEW_DAYS;
// The same from the receiving side: a task that has arrived and that its owner has not confirmed yet.
const fresh = (task, st, day) => st.kind !== 'done' && !local.confirmed.has(task.id) && day - task.start <= NEW_DAYS;
const arrived = (day) => tally([ui.me], day).list.filter((x) => fresh(x.task, x.st, day)).length;

// ---------- small pieces of HTML ----------
const svg = (d) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICON = { doing: svg('<path d="M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5"/>'), todo: svg('<circle cx="12" cy="12" r="8.5"/>'),
  stuck: svg('<circle cx="12" cy="5.5" r="2.5"/><circle cx="5.5" cy="18" r="2.5"/><circle cx="18.5" cy="18" r="2.5"/><path d="M12 8v3.5M12 11.5 7 16M12 11.5l5 4.5"/>'),
  done: svg('<circle cx="12" cy="12" r="8.5"/><path d="m8.2 12.4 2.7 2.7 4.9-5.6"/>'), none: svg('<circle cx="12" cy="12" r="8.5"/><path d="M8.5 12h7"/>'),
  tree: svg('<circle cx="12" cy="5.5" r="2.5"/><circle cx="5.5" cy="18" r="2.5"/><circle cx="18.5" cy="18" r="2.5"/><path d="M12 8v3.5M12 11.5 7 16M12 11.5l5 4.5"/>'),
  list: svg('<path d="M9 6.5h11M9 12h11M9 17.5h11"/><circle cx="4.5" cy="6.5" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="17.5" r="1"/>'),
  send: svg('<path d="M20.5 3.5 3.5 10.2l6.6 2.7 2.7 6.6zM10.1 12.9l10.4-9.4"/>'), inbox: svg('<path d="M3.5 13 6.5 5h11l3 8v6h-17zM3.5 13h5l1.3 2.8h4.4L15.5 13h5"/>') };
const mark = (kind) => `<i class="tmark ${kind}">${kind === 'done' ? '✓' : kind === 'stuck' ? '!' : ''}</i>`;
const due = (task) => task.due ? t(task.due.slice(5).replace('-', '/') + ' 前', `due ${task.due.slice(5).replace('-', '/')}`) : '';
const pill = (kind) => `<span class="tpill ${kind}">${LABEL[kind]()}</span>`;
function ring(kind, pct, size = 22) { const r = size / 2 - 2.5, len = 2 * Math.PI * r, part = kind === 'done' ? 1 : kind === 'todo' || kind === 'none' ? 0 : pct == null ? (kind === 'stuck' ? .3 : .55) : pct / 100;
  return `<svg class="tring ${kind}" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" class="bg"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" class="fg" stroke-dasharray="${(len * part).toFixed(1)} ${len.toFixed(1)}" transform="rotate(-90 ${size / 2} ${size / 2})"/></svg>`; }
const facts = (task, day) => `<div class="tdetails">${[[t('项目', 'Project'), task.project || '—'], [t('谁交办的', 'Handed out by'), D.people[task.by] || '—'], [t('交给谁', 'Handed to'), D.people[task.owner] || first(task.owner)],
  [t('交办日期', 'Handed out'), c.dateOf(task.start)], [t('截止日期', 'Due'), task.due || t('没有写', 'Not set')],
  [t('状态变化', 'Status changes'), task.events.filter(([d]) => d <= day).map(([d, s]) => `${short(d)} ${s.replace('_', ' ')}`).join(' → ')]].map(([a, b]) => c.fact(a, esc(b))).join('')}</div>`;
// Short notes on a task, between the person doing it and the person who handed it out: a line to write one, and
// the ones already sent. Either side can write at any time.
const sayBox = (task, to) => `<span class="tsay"><input name="note" autocomplete="off" maxlength="140" placeholder="${t(`给 ${first(to)} 留一句话`, `Short note to ${first(to)}`)}" value="${esc(ui.draft.note)}"><button data-act="note" data-id="${task.id}" title="${t('发送', 'Send')}">${ICON.send}</button></span>`;
const said = (task, to) => (local.notes.get(task.id) || []).map(([d, text]) => `<div class="tsaid">${ICON.done}<span>${esc(text)}<small>${t(`已发给 ${first(to)} · ${short(d)}`, `Sent to ${first(to)} · ${short(d)}`)}</small></span></div>`).join('');
const spot = (key, id, kind, h, wide = false, pose = kind) => `<div class="spot${wide ? ' wide' : ''}" data-fig="${key}" data-p="${id}" data-kind="${kind}" data-pose="${pose}" style="height:${h}px"></div>`;

// ---------- Tool 1: one employee's own tasks, received or handed out ----------
const fold = (n, rows) => n ? `<button class="tfold${ui.done ? ' on' : ''}" data-act="fold">${ICON.done}<span>${t(`已完成 · ${n} 个`, `Done · ${n}`)}</span><i>›</i></button>${ui.done ? rows : ''}` : '';
const head1 = (sub, n = arrived(ui.day)) => `<header><h2>${t('任务', 'Tasks')}</h2><p>${sub}</p>
  <div class="tmode"><button data-act="side" data-m="out" class="${ui.side === 'out' ? 'on' : ''}">${ICON.send}${t('发布任务', 'Hand out')}</button><button data-act="side" data-m="in" class="${ui.side === 'in' ? 'on' : ''}">${ICON.inbox}${t('接受工作', 'Receive')}${n ? `<em title="${t('等待接收', 'Waiting for you')}">${n}</em>` : ''}</button></div></header>`;
const note1 = () => local.status.size || local.confirmed.size || local.made || local.notes.size ? `<p class="tnote"><button class="mini" data-act="reset">${t('恢复', 'Reset')}</button></p>` : '';
function tool1(day) { return ui.side === 'out' ? tool1out(day) : tool1in(day); }
function tool1in(day) {
  const me = ui.me, mine = tally([me], day), n = arrived(day), order = { stuck: 0, doing: 1, todo: 2, done: 3 };
  const open = mine.list.filter((x) => x.st.kind !== 'done').sort((a, b) => b.task.start - a.task.start);
  const focus = ui.shut ? null : mine.list.find((x) => x.task.id === ui.focus) || open[0] || null;      // shut: the card is folded back into the list
  const others = mine.list.filter((x) => x !== focus).sort((a, b) => order[a.st.kind] - order[b.st.kind] || b.st.at - a.st.at);
  const rest = others.filter((x) => x.st.kind !== 'done'), past = others.filter((x) => x.st.kind === 'done');       // the queue holds what is still to do; finished tasks fold away below it
  const from = ui.shut ? null : focus?.task.by && focus.task.by !== me && D.people[focus.task.by] ? focus.task.by : staff[me]?.manager;
  let card;
  if (focus) { const { task, st } = focus, isNew = fresh(task, st, day), who = task.by && D.people[task.by] ? task.by : from || me;
    card = `<div class="tcard ${isNew ? 'new' : st.kind}" data-wire="card"><button class="tshut" data-act="shut" title="${t('收起，放回列表', 'Fold back into the list')}">${svg('<path d="M6 12h12"/>')}</button>
      <div class="thead"><span class="av">${esc(first(who)[0])}</span><b>${esc(first(who))}</b><small>· ${esc(roleOf(who))}</small><time title="${t('交办日期', 'Handed out')}">${short(task.start)}</time></div>
      <div class="tlabel"><span>${isNew ? t('新任务 · 等待接收', 'New task · Waiting for you') : st.kind === 'done' ? t('已完成', 'Done') : t('已确认', 'Confirmed')}${st.why ? ` · ${st.why}` : ''}</span></div>
      <div class="ttitle">${esc(task.text)}</div>
      <div class="tsub">${esc(task.project)}${task.due ? ` · ${due(task)}` : ''}</div>
      ${isNew ? '' : `<div class="tseg">${['todo', 'doing', 'stuck', 'done'].map((k) => `<button data-act="set" data-id="${task.id}" data-s="${k}" class="${k}${st.kind === k ? ' on' : ''}">${LABEL[k]()}</button>`).join('')}</div>`}
      <div class="tbtns">${isNew ? `<button class="go" data-act="confirm" data-id="${task.id}">✓ ${t('确认收到', 'Confirm')}</button>` : ''}<button class="ghost" data-act="details">${ui.details ? t('收起详情', 'Hide details') : t('查看详情', 'View details')}</button>
        ${isNew ? '' : sayBox(task, who)}</div>
      ${said(task, who)}
      ${ui.details ? facts(task, day) : ''}
    </div>`; }
  else if (ui.shut && mine.list.length) card = '';
  else card = `<div class="tcard empty" data-wire="card"><div class="tlabel"><span>${t('这一天', 'On this day')}</span></div><div class="ttitle">${t(`${first(me)} 手上没有任务`, `Nothing on ${first(me)}'s plate`)}</div><div class="tsub">${t('拖动下面的时间条，看别的日子。', 'Drag the time bar below to see other days.')}</div></div>`;
  const row = (wire) => ({ task, st }) => `<button class="trow ${st.kind}" data-act="focus" data-id="${task.id}"${wire ? ' data-wire="row"' : ''}>${ICON[st.kind]}<span class="tt" title="${esc(task.text)}${task.due ? ' · ' + esc(due(task)) : ''}">${esc(task.text)}</span>${fresh(task, st, day) ? `<span class="tpill wait">${t('等待接收', 'Waiting')}</span>` : pill(st.kind)}${ring(st.kind, null, 26)}<span class="tdue">${st.kind === 'done' ? '100%' : st.kind === 'todo' ? '0%' : ''}</span><i>›</i></button>`;
  const rows = rest.map(row(true)).join('') + fold(past.length, past.map(row(false)).join(''));
  return `<section class="tool t1">
    ${head1(t('你的任务 · 状态清楚 · 随手更新', 'Your tasks · Clear status · Quick update'))}
    <div class="stage1">
      <div class="me">${spot('t1me' + me, me, mine.kind, 200, true)}<div class="who"><b>${esc(first(me))}</b><small><i></i>${esc(roleOf(me))}</small></div></div>
      <div class="flow">
        <div class="ttop">${n ? `<div class="twait"><i></i><b>${t('等待接收', 'Waiting for you')}</b><small>${t(`${n} 个新任务等你确认`, `${n} new ${n === 1 ? 'task' : 'tasks'} to confirm`)}</small></div>` : ''}
          ${from ? `<div class="mgr">${spot('t1by' + from, from, 'doing', 112, false, focus ? 'give' : 'todo')}<div class="who"><b>${esc(first(from))}</b><small>${esc(roleOf(from))}</small></div></div>` : ''}</div>
        ${card}<div class="trows">${rows}</div>
      </div>
    </div>
    ${note1()}
  </section>`;
}
// Hand out: a new task to write at the top, the tasks this person has handed out below (waiting first, then stuck).
function tool1out(day) {
  const me = ui.me, dr = ui.draft, rank = { wait: 0, stuck: 1, doing: 2, todo: 3, done: 4 };
  const sent = tasks.filter((x) => x.by === me && x.owner !== me).map((task) => ({ task, st: stateOf(task, day) })).filter((x) => x.st)
    .map((x) => ({ ...x, k: waiting(x.task, x.st, day) ? 'wait' : x.st.kind })).sort((a, b) => rank[a.k] - rank[b.k] || b.task.start - a.task.start);
  const team = teams(me, day), projects = Object.keys(team).sort(), recent = [...sent].sort((a, b) => b.task.start - a.task.start);
  if (!projects.includes(dr.project)) dr.project = recent.find((x) => team[x.task.project])?.task.project || projects[0] || '';
  const names = [...(team[dr.project] || [])].sort((a, b) => first(a).localeCompare(first(b)));
  if (!names.includes(dr.to)) dr.to = recent.find((x) => x.task.project === dr.project && names.includes(x.task.owner))?.task.owner || names[0] || '';
  const kind = !sent.length ? 'none' : sent.some((x) => x.k === 'stuck') ? 'stuck' : sent.some((x) => x.k !== 'done') ? 'doing' : 'done', theirs = dr.to ? tally([dr.to], day).kind : 'none';
  const option = (v, label, on) => `<option value="${esc(v)}"${on ? ' selected' : ''}>${esc(label)}</option>`;
  const card = !ui.compose ? `<button class="tfold add" data-act="compose" data-wire="card">${svg('<path d="M12 6v12M6 12h12"/>')}<span>${t('新建任务', 'New task')}</span><i>›</i></button>` : `<div class="tcard new compose" data-wire="card"><button class="tshut" data-act="compose" title="${t('收起', 'Fold')}">${svg('<path d="M6 12h12"/>')}</button>
      <div class="tlabel"><span>${t('新建任务', 'New task')}</span></div>
      <input name="text" autocomplete="off" placeholder="${t('要做什么', 'What needs doing')}" value="${esc(dr.text)}">
      <div class="tfields"><label>${t('项目', 'Project')}<select name="project">${projects.map((p) => option(p, p, p === dr.project)).join('')}</select></label>
        <label title="${t('这个项目里和你平级或比你低的成员', 'Members of this project in your grade or below')}">${t('交给', 'To')}<select name="to">${names.map((id) => option(id, first(id), id === dr.to)).join('')}</select></label>
        <label>${t('截止日期', 'Due')}<input type="date" name="due" min="${c.dateOf(day)}" value="${esc(dr.due)}"></label></div>
      <div class="tbtns"><button class="go" data-act="post">${t('发布', 'Hand out')}</button></div>
    </div>`;
  if (!projects.length) return `<section class="tool t1">${head1(t('你派出的任务 · 谁确认了 · 做到哪了', 'Tasks you handed out · Who confirmed · How far along'))}<div class="stage1"><div class="me">${spot('t1me' + me, me, 'none', 200, true)}<div class="who"><b>${esc(first(me))}</b><small><i></i>${esc(roleOf(me))}</small></div></div>
    <div class="flow"><div class="tcard empty" data-wire="card"><div class="ttitle">${t('这一天没有可以交办的人', 'No one to hand a task to on this day')}</div><div class="tsub">${t('任务只能交给同一个项目里平级或下级的成员。', 'A task can only go to a member of one of your projects in your grade or below.')}</div></div></div></div>${note1()}</section>`;
  const row = (wire) => ({ task, st, k }) => `<button class="trow ${st.kind}" data-act="sent" data-id="${task.id}"${wire ? ' data-wire="row"' : ''}${ui.sent === task.id && !ui.compose ? ' data-wire-to' : ''}>${ICON[st.kind]}<span class="tt" title="${esc(task.text)}">${esc(task.text)}<small>→ ${esc(first(task.owner))}${task.project ? ' · ' + esc(task.project) : ''}${task.due ? ' · ' + esc(due(task)) : ''}${st.why ? ' · ' + st.why : ''}</small></span>${k === 'wait' ? `<span class="tpill wait">${t('待确认', 'Not confirmed')}</span>` : pill(st.kind)}<i>›</i></button>${ui.sent === task.id ? `<div class="tthread">${sayBox(task, task.owner)}${said(task, task.owner)}</div>${facts(task, day)}` : ''}`;
  // The open task moves to the top of the list, as on the Receive side, so the line from the person at the top right
  // always ends at the same point and does not cross other tasks; closing it puts the list back in its order.
  const first1 = (list) => [...list.filter((x) => x.task.id === ui.sent), ...list.filter((x) => x.task.id !== ui.sent)];
  const live = first1(sent.filter((x) => x.k !== 'done')), past = sent.filter((x) => x.k === 'done'), rows = live.map(row(true)).join('') + fold(past.length, past.map(row(false)).join(''));
  // The person on the other end stands at the top right, as on the Receive side: whoever the new task is for, or else whoever has the task that is open.
  const open = sent.find((x) => x.task.id === ui.sent && (x.k !== 'done' || ui.done)), to = ui.compose ? dr.to : open?.task.owner, mood = ui.compose ? theirs : open?.st.kind;
  return `<section class="tool t1">
    ${head1(t('你派出的任务 · 谁确认了 · 做到哪了', 'Tasks you handed out · Who confirmed · How far along'))}
    <div class="stage1">
      <div class="me">${spot('t1me' + me, me, kind, 200, true, 'give')}<div class="who"><b>${esc(first(me))}</b><small><i></i>${esc(roleOf(me))}</small></div></div>
      <div class="flow">
        ${to ? `<div class="mgr">${spot('t1to' + to, to, mood, 112)}<div class="who"><b>${esc(first(to))}</b><small>${esc(roleOf(to))}</small></div></div>` : ''}
        ${card}
        ${sent.length ? '' : `<div class="tsent">${t('这段时间没有派出的任务。', 'Nothing handed out in this period.')}</div>`}
        <div class="trows sent">${rows}</div>
      </div>
    </div>
    ${note1()}
  </section>`;
}
function say(id) { const text = ui.draft.note.trim(); if (!text) return false;
  local.notes.set(id, [...(local.notes.get(id) || []), [ui.day, text]]); ui.draft.note = ''; return true; }
function post() { const dr = ui.draft, text = dr.text.trim(); if (!text || !dr.to) return false;
  tasks.push({ id: 'here-' + (++local.made), text, project: dr.project, owner: dr.to, by: ui.me, due: dr.due || null, events: [[ui.day, 'open']], start: ui.day, dueDay: dr.due ? c.dayOf(dr.due) : null, made: true });
  dr.text = ''; dr.due = ''; return true; }

// ---------- Tool 2: the company, level by level ----------
function node(id, day, cls, row, col, span, parent) { const team = [id, ...below(id)], n = tally(cls === 'leaf' && !(kids[id] || []).length ? [id] : team, day), more = team.length - 1;
  const size = cls === 'big' ? 118 : cls === 'mid' ? 104 : 92, state = more && n.stuck ? `<span class="tpill stuck">${LABEL.stuck()} ${n.stuck}</span>` : pill(n.kind);
  const body = cls === 'leaf'
    ? `<div class="nleaf"><b>${esc(first(id))}${more ? `<sup>+${more}</sup>` : ''}</b><span class="nstate ${n.kind}">${mark(n.kind)}${LABEL[n.kind]()}</span><span class="npct">${n.total ? n.pct + '%' : '—'}</span></div>`
    : `<div class="ncard"><div><b>${esc(first(id))}</b><small>· ${esc(roleOf(id))}${more ? ` · ${t(`${more + 1} 人`, `${more + 1} people`)}` : ''}</small></div><div class="nline">${ring(n.kind, n.pct, 30)}<span class="npct">${n.total ? n.pct + '%' : '—'}</span>${state}</div></div>`;
  return `<div class="node ${cls}${cls === 'mid' && span < 3 ? ' narrow' : ''} ${n.kind}${id === ui.who ? ' picked' : ''}" data-act="pick" data-p="${id}" data-node="${id}" data-parent="${parent || ''}" title="${(kids[id] || []).length ? t('点一下：看这个团队', 'Click to open this team') : t('点一下：看这个人的任务', 'Click to see this person\'s tasks')}${n.total ? ` · ${n.done}/${n.total}` : ''}" style="grid-row:${row};grid-column:${col} / span ${span}">${spot('t2' + id, id, n.kind, size)}${body}</div>`; }
// People in other teams, in a lower grade than the manager looking: nobody there reports to this manager, so until now
// the manager could not tell who is busy. One figure each, with the number of tasks still open on that day, fewest first: the manager judges from the number who could be asked for.
const onProjects = (id, day) => [...new Set((staff[id]?.projects || []).filter(([, a, b]) => a <= day && day <= b).map(([name]) => name))];
function other(id, day) { const n = tally([id], day), open = n.doing + n.stuck, kind = !open ? 'done' : n.stuck ? 'stuck' : 'doing', asked = local.asks.has(id);
  const np = onProjects(id, day).length, state = t(`${open} 个未完成任务`, `${open} open ${open === 1 ? 'task' : 'tasks'}`) + (n.stuck ? t(' · 卡住', ' · stuck') : '');
  return `<button type="button" aria-pressed="${ui.ask === id}" class="onode ${kind}${ui.ask === id ? ' picked' : ''}" data-act="ask" data-p="${id}" title="${t('点一下：请这个人的上级协调', 'Click to ask this person\'s manager for their time')}">${spot('t2o' + id, id, kind, 78, false, !open ? 'todo' : kind)}
    <b>${esc(first(id))}</b><span class="nload">${t(`${np} 个项目`, `${np} ${np === 1 ? 'project' : 'projects'}`)}</span><span class="nstate ${kind}">${mark(kind)}${state}</span><small>${esc(roleOf(id))}</small><small>${asked ? t(`已问 ${first(staff[id].manager)}`, `Asked ${first(staff[id].manager)}`) : t(`上级 ${first(staff[id].manager)}`, `Reports to ${first(staff[id].manager)}`)}</small></button>`; }
function askbar(id, day) { const n = tally([id], day), open = n.list.filter((x) => x.st.kind !== 'done'), last = n.list.filter((x) => x.st.kind === 'done').sort((a, b) => b.st.at - a.st.at)[0], mgr = first(staff[id].manager), sent = local.asks.get(id);
  const on = onProjects(id, day).map(esc), where = on.length ? t(`在做：${on.join('、')}`, `On: ${on.join(', ')}`) : t('当天不在任何项目上', 'On no project that day');
  const now = where + ' · ' + (open.length ? open.map((x) => `${esc(x.task.text)} (${esc(x.task.project)}${x.st.why ? ' · ' + x.st.why : ''})`).join(' · ') : t(`没有未完成的任务${last ? ` · 上一个 ${short(last.st.at)} 完成` : ''}`, `No open tasks${last ? ` · last one finished ${short(last.st.at)}` : ''}`));
  return `<div class="overview askbar"><b>${t(`请 ${mgr} 协调 ${first(id)}`, `Ask ${mgr} for ${first(id)}'s time`)}<small title="${now}">${now}</small></b>
    ${sent ? `<span class="askq">“${esc(sent.text)}”</span><span class="tpill wait">${t(`已发给 ${mgr} · 等答复`, `Sent to ${mgr} · waiting for an answer`)}</span><button class="mini" data-act="askCancel">${t('撤回', 'Withdraw')}</button>`
      : `<input name="ask" aria-label="${t('协作请求', 'Request message')}" autocomplete="off" placeholder="${t('需要帮什么、哪个项目、多久', 'Task, project and time needed')}" value="${esc(ui.askText)}"><button class="go" data-act="askSend">${t(`发给 ${mgr}`, `Send to ${mgr}`)}</button>`}
    <button class="mini" data-act="askShut" title="${t('收起', 'Close')}">×</button></div>`; }
function tool2(day) {
  const root = ui.root || top, second = kids[root] || [], spans = second.map((p) => Math.max(1, (kids[p] || []).length)), cols = Math.max(1, spans.reduce((a, b) => a + b, 0));
  let tree = node(root, day, 'big', 1, 1, cols, null), col = 1;
  second.forEach((p, i) => { const grand = kids[p] || [];
    tree += node(p, day, grand.length ? 'mid' : 'leaf', grand.length ? 2 : 3, col, spans[i], root);   // someone with no team stands in the bottom row
    grand.forEach((g, j) => { tree += node(g, day, 'leaf', 3, col + j, 1, p); }); col += spans[i]; });
  const mine = [root, ...below(root)], openOf = (id) => { const n = tally([id], day); return n.doing + n.stuck; };
  const others = Object.keys(staff).filter((id) => !mine.includes(id) && grade(id) && grade(id) < grade(root)).sort((a, b) => openOf(a) - openOf(b) || onProjects(a, day).length - onProjects(b, day).length || grade(b) - grade(a) || first(a).localeCompare(first(b)));
  if (ui.ask && !others.includes(ui.ask)) ui.ask = null;
  const all = tally(mine, day), share = (n) => all.total ? Math.round(n / all.total * 100) : 0, rank = { stuck: 0, doing: 1, todo: 2, done: 3 };
  const list = (ui.who ? `<p class="tsent">${t(`${first(ui.who)} 的任务`, `${first(ui.who)}'s tasks`)} <button class="mini" data-act="who">${t('看全部', 'Show all')}</button></p>` : '') + all.list.filter((x) => !ui.who || x.task.owner === ui.who).sort((a, b) => rank[a.st.kind] - rank[b.st.kind] || b.st.at - a.st.at)
    .map(({ task, st }) => `<button class="trow ${st.kind}" data-act="open" data-id="${task.id}">${ICON[st.kind]}<span class="tt">${esc(task.text)}<small>${esc(first(task.owner))} · ${esc(task.project)}${st.why ? ' · ' + st.why : ''}</small></span>${pill(st.kind)}<i>›</i></button>${ui.open === task.id ? facts(task, day) : ''}`).join('');
  const stat = (k, n) => `<div class="ostat ${k}">${mark(k)}<span>${LABEL[k]()}</span><b>${n}</b><small>(${share(n)}%)</small></div>`;
  return `<section class="tool t2">
    <header><small class="tk">${ui.root && ui.root !== top ? `<button class="mini" data-act="up">← ${esc(first(staff[ui.root].manager))}</button>` : ''}</small><h2>${t('团队脉搏', 'Team Pulse')}</h2>
      <p>${t('看进度，发现卡点，跨团队找帮手。', 'See progress, spot blockers, and find help across teams.')}</p>
      <div class="tmode"><button data-act="mode" data-m="tree" class="${ui.mode === 'tree' ? 'on' : ''}">${ICON.tree}${t('层级', 'Hierarchy')}</button><button data-act="mode" data-m="list" class="${ui.mode === 'list' ? 'on' : ''}">${ICON.list}${t('任务', 'Tasks')}</button></div></header>
    ${ui.mode === 'tree' ? `<div class="tree" style="grid-template-columns:repeat(${cols},minmax(0,1fr))">${tree}</div>${others.length ? `<div class="others"><p><b>${t('其他团队', 'Other teams')}</b>${t('选择成员，向其上级申请协作。', 'Select a person to ask their manager for time.')}</p><div class="orow">${others.map((id) => other(id, day)).join('')}</div></div>` : ''}` : `<div class="tlist">${list || `<p class="tnote">${t('这段时间没有任务。', 'No tasks in this period.')}</p>`}</div>`}
    ${ui.mode === 'tree' && ui.ask ? askbar(ui.ask, day) : `<div class="overview"><b>${t('团队概览', 'Team Overview')}<small>${t(`${first(root)} 和下面所有人 · 最近 ${WINDOW} 天的 ${all.total} 个任务`, `${first(root)} and everyone below · ${all.total} tasks in the last ${WINDOW} days`)}</small></b>
      ${stat('done', all.done)}${stat('doing', all.doing)}${stat('stuck', all.stuck)}</div>`}
  </section>`;
}

// ---------- lines of light between people, cards and rows ----------
// The page is drawn for a 1672 x 941 window and scaled as a whole to fit the one it is in.
let zoom = 1;
function fit() { zoom = Math.max(.45, Math.min(1.25, innerWidth / 1672, innerHeight / 941)); box.style.zoom = zoom; box.style.inset = `${(document.documentElement.classList.contains('embed') ? 18 : 70) / zoom}px ${18 / zoom}px ${80 / zoom}px`; }
function wires() { if (!box || box.hidden) return; const el = box.querySelector('svg.wires'), o = box.getBoundingClientRect(); if (!el) return;
  const at = (e, fx, fy) => { const r = e.getBoundingClientRect(); return [(r.left - o.left + r.width * fx) / zoom, (r.top - o.top + r.height * fy) / zoom]; };
  const curve = ([x1, y1], [x2, y2], bend = 'v') => bend === 'v' ? `M${x1} ${y1}C${x1} ${(y1 + y2) / 2} ${x2} ${(y1 + y2) / 2} ${x2} ${y2}` : `M${x1} ${y1}C${(x1 + x2) / 2} ${y1} ${(x1 + x2) / 2} ${y2} ${x2} ${y2}`;
  let h = ''; const link = (a, b, bend, cls = '') => { h += `<path class="${cls}" d="${curve(a, b, bend)}"/><circle cx="${b[0]}" cy="${b[1]}" r="3"/>`; };
  const one = (q) => box.querySelector(q), me = one('.t1 .me .spot'), by = one('.t1 .mgr .spot'), card = one('.t1 [data-wire=card]');
  if (me) { if (card) link(at(me, .8, .62), at(card, 0, .5), 'h', 'gold'); const fl = one('.t1 .flow').getBoundingClientRect(); box.querySelectorAll('.t1 [data-wire=row]').forEach((row) => { const r = row.getBoundingClientRect(); if (r.top >= fl.top && r.bottom <= fl.bottom) link(at(me, .76, .8), at(row, 0, .5), 'h'); }); }
  const end = one('.t1 [data-wire-to]') || card; if (by && end) link(at(by, .22, .9), at(end, .3, 0), 'v', 'gold');
  box.querySelectorAll('.t2 .node[data-parent]').forEach((n) => { const p = n.dataset.parent && one(`.t2 .node[data-node="${n.dataset.parent}"] .spot`); if (p) link(at(p, .5, .93), at(n.querySelector('.spot'), .5, .1), 'v'); });
  el.setAttribute('viewBox', `0 0 ${o.width / zoom} ${o.height / zoom}`); el.innerHTML = h; }

function render() { if (!box || box.hidden) return; fit(); const typing = box.contains(document.activeElement) && ['text', 'note', 'ask'].includes(document.activeElement.name) && document.activeElement.name, up = box.querySelector('.t1 .flow')?.scrollTop;
  box.classList.toggle('one', !!ONLY); box.innerHTML = (ONLY === '2' ? '' : tool1(ui.day)) + (ONLY === '1' ? '' : tool2(ui.day)) + '<svg class="wires"></svg>'; if (up) box.querySelector('.t1 .flow').scrollTop = up; if (typing) { const el = box.querySelector(`[name=${typing}]`); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } } spots = [...box.querySelectorAll('.spot')]; wires(); requestAnimationFrame(wires); }

// ---------- the 3D characters: a disc of light, joints to pose, a face that changes ----------
// What each pose asks of the joints: arm = [swing forward (-) or back, lift sideways], head = nod down (+) or up.
const POSE = {
  todo: { armL: [0, 0], armR: [0, 0], head: 0, lean: 0 }, none: { armL: [0, 0], armR: [0, 0], head: 0, lean: 0 },
  doing: { armL: [-1.12, .16], armR: [-1.12, -.16], head: .3, lean: .05, laptop: true },
  stuck: { armL: [-.12, -.1], armR: [-2.62, -.5], head: .52, lean: .2, frown: true },
  done: { armL: [0, -2.5], armR: [0, 2.5], head: -.24, lean: -.04, cheer: true },
  give: { armL: [0, 0], armR: [-1.35, .3], head: .08, lean: .03, note: true } };
function figure(key, id, wide) { if (figures.has(key)) return figures.get(key); const { THREE } = c;
  const ch = c.person(group, { id, name: D.people[id] || id, role: staff[id]?.role || '' }), body = ch.group.children.find((x) => x.isGroup);
  // Joints: everything above the neck turns with the head, each arm (and what it carries) swings from its shoulder.
  const head = new THREE.Group(); head.position.set(0, .92, 0); const arms = [-1, 1].map((sd) => { const a = new THREE.Group(); a.position.set(sd * .24, .79, 0); return a; });
  const parts = [...body.children]; body.add(head, ...arms); ch.group.updateWorldMatrix(true, true); let smile = null; const carried = [];
  for (const m of parts) { const q = m.position;
    if (q.y > .93) { if (m.geometry?.type === 'TorusGeometry' && Math.abs(q.x) < .01 && q.y < 1.03) smile = m; head.attach(m); }
    else if (Math.abs(q.x) > .2 && q.y > .3 && q.y < .7) { if (Math.abs(q.x) > .28) carried.push(m); arms[q.x < 0 ? 0 : 1].attach(m); } }
  const dark = new THREE.MeshStandardMaterial({ color: 0x1b1b1f, roughness: .8 });
  const brows = [-1, 1].map((sd) => { const b = new THREE.Mesh(new THREE.BoxGeometry(.07, .016, .016), dark); b.position.set(sd * .066, 1.118 - .92, .15); b.rotation.z = sd * -.5; b.visible = false; head.add(b); return b; });
  const drop = new THREE.Mesh(new THREE.SphereGeometry(.026, 10, 8), new THREE.MeshBasicMaterial({ color: 0x9FD6FF })); drop.scale.y = 1.5; drop.position.set(.15, 1.1 - .92, .1); drop.visible = false; head.add(drop);
  const laptop = new THREE.Group(); laptop.position.set(0, .5, .36); laptop.visible = false; body.add(laptop);
  const base = new THREE.Mesh(new THREE.BoxGeometry(.34, .02, .22), new THREE.MeshStandardMaterial({ color: 0xC9CED8, roughness: .5 })); laptop.add(base);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(.34, .22, .015), new THREE.MeshStandardMaterial({ color: 0xC9CED8, roughness: .5 })); lid.position.set(0, .1, .13); lid.rotation.x = .35; laptop.add(lid);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(.3, .18), new THREE.MeshBasicMaterial({ color: 0xBFE3FF })); screen.position.set(0, .1, .121); screen.rotation.set(.35, Math.PI, 0); laptop.add(screen);
  const note = new THREE.Mesh(new THREE.BoxGeometry(.2, .15, .012), new THREE.MeshBasicMaterial({ color: 0xFFDFA6 })); note.position.set(.03, -.47, .05); note.rotation.x = -.5; note.visible = false; arms[1].add(note);
  // The disc of light the person stands on, in the colour of their status.
  const R = wide ? .9 : .58, halo = new THREE.Group(); ch.group.add(halo);
  const lit = (m) => { m.userData.tint = true; halo.add(m); return m; }, flat = (m) => { m.rotation.x = -Math.PI / 2; return m; };
  [[1, .034, 1], [1.4, .012, .5], [1.82, .008, .26], ...(wide ? [[2.3, .007, .16], [2.9, .005, .08]] : [])].forEach(([k, tube, op]) => { const m = lit(new THREE.Mesh(new THREE.TorusGeometry(R * k, tube, 8, 96), new THREE.MeshBasicMaterial({ color: COLOR.doing, transparent: true, opacity: op }))); m.rotation.x = Math.PI / 2; m.position.y = .03; });
  lit(flat(new THREE.Mesh(new THREE.CircleGeometry(R, 64), new THREE.MeshBasicMaterial({ color: COLOR.doing, transparent: true, opacity: .3, depthWrite: false, blending: THREE.AdditiveBlending })))).position.y = .02;
  lit(flat(new THREE.Mesh(new THREE.PlaneGeometry(R * 6, R * 6), new THREE.MeshBasicMaterial({ map: c.dotTexture(), color: COLOR.doing, transparent: true, opacity: wide ? .3 : .55, depthWrite: false, blending: THREE.AdditiveBlending })))).position.y = .012;
  lit(flat(new THREE.Mesh(new THREE.PlaneGeometry(R * 2.4, R * 2.4), new THREE.MeshBasicMaterial({ map: c.dotTexture(), color: COLOR.doing, transparent: true, opacity: wide ? .6 : .8, depthWrite: false, blending: THREE.AdditiveBlending })))).position.y = .016;
  const f = { ...ch, body, head, arms, smile, brows, drop, laptop, note, carried, halo, wide, kind: '', pose: 'todo', now: { aL: [0, 0], aR: [0, 0], head: 0, lean: 0 }, seed: (id.charCodeAt(0) * 7 + id.length * 13) % 10 };
  figures.set(key, f); return f; }
function tint(f, kind) { if (f.kind === kind) return; f.kind = kind; const hex = COLOR[kind] || COLOR.none;
  f.halo.traverse((m) => { if (m.userData.tint) m.material.color.setHex(hex); }); f.ring.material.color.setHex(hex); }
// Ease the joints toward the pose, and keep a little life in it: typing hands, a shaking head, a small jump.
function pose(f, name, dt, time) { const want = POSE[name] || POSE.todo, k = 1 - Math.pow(.004, dt), n = f.now, w = time * 1 + f.seed;
  if (f.pose !== name) { f.pose = name; f.laptop.visible = !!want.laptop; f.note.visible = !!want.note; f.brows.forEach((b) => { b.visible = !!want.frown; }); f.drop.visible = !!want.frown;
    f.carried.forEach((m) => { m.visible = !want.laptop && !want.frown && !want.note; });
    if (f.smile) { f.smile.rotation.z = want.frown ? 0 : Math.PI; f.smile.position.y = (want.frown ? .952 : .9856) - .92; f.smile.scale.setScalar(want.cheer ? 1.35 : 1); } }
  for (const i of [0, 1]) { n.aL[i] += (want.armL[i] - n.aL[i]) * k; n.aR[i] += (want.armR[i] - n.aR[i]) * k; } n.head += (want.head - n.head) * k; n.lean += (want.lean - n.lean) * k;
  const type = want.laptop ? Math.sin(w * 9) * .05 : 0, wave = want.cheer ? Math.sin(w * 5) * .16 : 0;
  f.arms[0].rotation.set(n.aL[0] + type, 0, n.aL[1] - wave); f.arms[1].rotation.set(n.aR[0] - type, 0, n.aR[1] + wave);
  f.head.rotation.set(n.head, want.frown ? Math.sin(w * 2.2) * .16 : 0, 0); f.body.rotation.x = n.lean;
  f.body.position.y = want.cheer ? Math.abs(Math.sin(w * 5)) * .05 : 0; if (want.frown) f.drop.position.y = 1.1 - .92 - (w * .22 % .12); }

// ---------- the sky behind: a planet beside the person in Tool 1, a horizon at the bottom left, more stars ----------
let planet, horizon;
function sky() { const { THREE } = c;
  const rock = (sun, edge, gain) => new THREE.ShaderMaterial({ uniforms: { sun: { value: new THREE.Vector3(...sun).normalize() }, edge: { value: edge }, gain: { value: gain } }, fog: false,
    vertexShader: 'varying vec3 n; varying vec3 v; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; v = -p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'uniform vec3 sun; uniform float edge; uniform float gain; varying vec3 n; varying vec3 v; void main(){ vec3 N = normalize(n); float rim = pow(1. - max(dot(N, normalize(v)), 0.), edge), lit = smoothstep(-.3, .8, dot(N, sun));' +
      ' gl_FragColor = vec4(vec3(.012, .016, .034) + vec3(.03, .04, .075) * lit + vec3(1., .85, .66) * rim * lit * gain + vec3(.2, .3, .7) * rim * .05, 1.); }' });
  // Dark bodies with a thin lit edge. Both stay nearer than every star, so no star shows through them.
  planet = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 48), rock([.55, .75, .2], 4.5, 1.1)); horizon = new THREE.Mesh(new THREE.SphereGeometry(60, 160, 96), rock([.1, 1, .25], 9, .9)); group.add(planet, horizon);
  const far = new Float32Array(1100 * 3); for (let i = 0; i < 1100; i++) { const r = 88 + Math.random() * 50, a = Math.random() * Math.PI * 2, b = Math.acos(2 * Math.random() - 1); far.set([r * Math.sin(b) * Math.cos(a), r * Math.cos(b), r * Math.sin(b) * Math.sin(a)], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(far, 3));
  group.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xDCE6FF, size: .32, map: c.dotTexture(), transparent: true, opacity: .75, depthWrite: false, fog: false }))); }

// Open one task, as the product page asks when a task on My Desk is clicked: my own task on the Receive side, one I handed out on the other.
function goto(id) { const task = tasks.find((x) => x.id === id); if (!task) return false;
  ui.side = task.owner === ui.me ? 'in' : 'out'; ui.done = stateOf(task, ui.day).kind === 'done'; ui.details = false; ui.draft.note = '';
  if (ui.side === 'in') { ui.focus = id; ui.shut = false; } else { ui.sent = id; ui.compose = false; }
  return true; }
export default {
  camera: { t: [0, 0, 0], r: DIST, th: 0, ph: 1.2 },
  build(ctx, g) { c = ctx; group = g; D = c.D; box = document.getElementById('tools');
    const front = new c.THREE.DirectionalLight(0xFFF4E2, 1.9); front.position.set(4, 16, 30); g.add(front, new c.THREE.AmbientLight(0xBFD0FF, .55)); sky();
    tasks = (D.tasks || []).map((task) => ({ ...task, start: task.events[0][0], dueDay: task.due ? c.dayOf(task.due) : null }));
    (D.staff || []).forEach((p) => { staff[p.id] = p; });
    Object.values(staff).forEach((p) => { if (p.manager) (kids[p.manager] ||= []).push(p.id); else top = p.id; });
    // People who lead a team first, so teams sit together on the left of each row.
    for (const k in kids) kids[k].sort((a, b) => (kids[b] || []).length - (kids[a] || []).length);
    if (ROOT && (kids[ROOT] || []).length) top = ROOT;   // a manager's own team is the whole of what they are shown
    if (!staff[ui.me]) ui.me = Object.keys(staff)[0];
    ui.goto = Q.get('task');
    addEventListener('message', (e) => { if (e.origin === location.origin && e.data?.betweenTool === 'task' && goto(e.data.id)) render(); });
    box.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (!b) return; const d = b.dataset;
      if (d.act === 'confirm') local.confirmed.add(d.id);
      else if (d.act === 'set') { local.confirmed.add(d.id); local.status.set(d.id, d.s); }
      else if (d.act === 'details') ui.details = !ui.details;
      else if (d.act === 'focus') { ui.focus = d.id; ui.shut = false; ui.details = false; ui.draft.note = ''; }
      else if (d.act === 'shut') { ui.shut = true; ui.details = false; }
      else if (d.act === 'note') { if (!say(d.id)) { box.querySelector('[name=note]')?.focus(); return; } }
      else if (d.act === 'side') { ui.side = d.m; ui.done = false; ui.draft.note = ''; }
      else if (d.act === 'fold') ui.done = !ui.done;
      else if (d.act === 'compose') ui.compose = !ui.compose;
      else if (d.act === 'sent') { ui.sent = ui.sent === d.id ? null : d.id; ui.draft.note = ''; }
      else if (d.act === 'post') { if (!post()) { box.querySelector('[name=text]')?.focus(); return; } }
      else if (d.act === 'reset') { local.confirmed.clear(); local.status.clear(); local.notes.clear(); local.asks.clear(); local.made = 0; tasks = tasks.filter((x) => !x.made); }
      else if (d.act === 'open') ui.open = ui.open === d.id ? null : d.id;
      else if (d.act === 'mode') { ui.mode = d.m; ui.who = null; }
      else if (d.act === 'who') ui.who = null;
      else if (d.act === 'ask') { ui.ask = ui.ask === d.p ? null : d.p; ui.askText = ''; }
      else if (d.act === 'askShut') ui.ask = null;
      else if (d.act === 'askCancel') local.asks.delete(ui.ask);
      else if (d.act === 'askSend') { const text = ui.askText.trim(); if (!text) { box.querySelector('[name=ask]')?.focus(); return; } local.asks.set(ui.ask, { text, day: ui.day }); ui.askText = ''; }
      else if (d.act === 'up') { ui.root = staff[ui.root]?.manager || null; ui.who = null; }
      // Tool 2 only: a person with a team opens the team; anyone else has their tasks listed.
      else if (d.act === 'pick') { if ((kids[d.p] || []).length) { if (d.p !== (ui.root || top)) { ui.root = d.p; ui.who = null; } } else { ui.who = d.p; ui.mode = 'list'; ui.open = null; } }
      render(); });
    box.addEventListener('input', (e) => { const n = e.target.name; if (n === 'ask') { ui.askText = e.target.value; return; } if (!(n in ui.draft)) return; ui.draft[n] = e.target.value; if (n === 'to' || n === 'project') render(); });
    box.addEventListener('keydown', (e) => { if (e.key !== 'Enter' || e.isComposing) return; const n = e.target.name;
      if (n === 'ask') { box.querySelector('[data-act=askSend]')?.click(); return; }
      if (n === 'text' ? post() : n === 'note' && say(box.querySelector('[data-act=note]').dataset.id)) render(); });
    addEventListener('resize', () => { if (!box.hidden) { fit(); requestAnimationFrame(wires); } }); box.addEventListener('scroll', wires, true);
  },
  show(on) { group.visible = on; box.hidden = !on; if (on) render(); },
  update(s) { ui.day = s.day; if (ui.goto) { goto(ui.goto); ui.goto = null; } render(); },
  // Each frame: stand every character on its spot in the page, at a size that matches the spot, in its pose.
  tick(dt = .016, time = 0) { if (!box || box.hidden) return; const { THREE } = c, cam = c.camera, seen = new Set();
    const fwd = new THREE.Vector3(), p = new THREE.Vector3(); cam.getWorldDirection(fwd);
    const tan = Math.tan(cam.fov * Math.PI / 360), unit = innerHeight / (2 * DIST * tan);                    // pixels per unit at DIST
    const put = (obj, x, y, dist) => obj.position.copy(cam.position).addScaledVector(p.set(x / innerWidth * 2 - 1, -(y / innerHeight * 2 - 1), .5).unproject(cam).sub(cam.position).normalize(), dist / p.dot(fwd));
    for (const el of spots) { const r = el.getBoundingClientRect(); if (!r.width) continue; const d = el.dataset, f = figure(d.fig, d.p, el.classList.contains('wide')); seen.add(d.fig);
      put(f.group, r.left + r.width / 2, r.bottom - r.height * (f.wide ? .26 : .17), DIST); f.group.scale.setScalar(r.height * (f.wide ? .6 : .76) / (HEIGHT * unit));
      f.group.rotation.y = f.wide ? .45 : d.pose === 'give' ? -.5 : 0;         // the person in Tool 1 turns toward their tasks, the one handing out toward the card
      f.group.visible = true; tint(f, d.kind); pose(f, d.pose, dt, time); }
    for (const [key, f] of figures) if (!seen.has(key)) f.group.visible = false;
    // The planet sits behind the person in Tool 1; the horizon is a far larger one, mostly below the screen.
    const me = spots[0]?.getBoundingClientRect(), far = DIST + 8;
    planet.visible = !!me?.width; if (me?.width) { put(planet, me.left + me.width * .14, me.top + me.height * .34, far); planet.scale.setScalar(me.height * .98 * 2 * far * tan / innerHeight); }
    const right = new THREE.Vector3(), up = new THREE.Vector3(); cam.matrixWorld.extractBasis(right, up, p);
    horizon.position.copy(cam.position).addScaledVector(fwd, 30).addScaledVector(up, -66.5).addScaledVector(right, -34); },
};
