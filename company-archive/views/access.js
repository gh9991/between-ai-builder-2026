// What a person may see of a project, and the admin's folder grants, shared by the five project views.
// The rule lives in db/access.py: the server asks `can_see` for the chosen day (c.state.acc) and this file only shows
// the answer. Default closed; members see their projects' files; an admin opens chosen folders to a person.
import { t, pl } from './lang.js';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
const leaf = (f) => f.split('/').pop();
const STATUS = { member: t('成员', 'Member'), former: t('曾是成员', 'Former member'), opened: t('已开放', 'Opened'), closed: t('未开放', 'Closed') };
const nameOf = (c, id) => c.D.people[id] || id;
const first = (c, id) => nameOf(c, id).split(' ')[0];
const proj = (c, id) => c.D.access_projects.find((p) => p.id === id);
const folderText = (fs, n = 2) => !fs ? t('整个项目', 'Whole project') : t(fs.slice(0, n).map(leaf).join('、') + (fs.length > n ? ` 等 ${fs.length} 个文件夹` : ''),
  fs.slice(0, n).map(leaf).join(', ') + (fs.length > n ? ` and ${fs.length - n} more ${pl(fs.length - n, 'folder')}` : ''));
const files = (n) => t(`${n} 份`, `${n} ${pl(n, 'file')}`);

// {member, open, status, level(s, e)}: level of a stretch of project time in days, 2 = through membership,
// 1 = only files an admin opened, 0 = nothing (from the server's per-phase answer for the chosen day).
export function access(c, project, sel) {
  if (!sel) return { member: false, open: false, level: () => 2 };
  const a = c.state.acc?.[sel]?.[project.id];
  if (!a) return { member: false, open: false, status: 'closed', level: () => 0 };
  const ph = a.phases.filter((p) => p.start && p.end).map((p) => [c.dayOf(p.start), c.dayOf(p.end), p.level]);
  const member = a.status === 'member' || a.status === 'former', base = a.files.membership || (member && !a.files.total) ? 2 : a.files.grant ? 1 : 0;
  const level = (s, e) => { let lv = -1; for (const [x, y, l] of ph) if (x <= e && y >= s) lv = Math.max(lv, l); return lv < 0 ? base : lv; };
  return { member, open: !member && a.grants.length > 0, status: a.status, level, since: a.periods.length ? c.dayOf(a.periods[0][0]) : null };
}

const grantState = (g, day) => g.revoked_by ? 'revoked' : g.valid_to && g.valid_to <= day ? 'expired' : g.valid_from > day ? 'future' : 'active';
const GSTATE = { active: t('有效', 'Active'), expired: t('已到期', 'Expired'), revoked: t('已收回', 'Withdrawn'), future: t('尚未生效', 'Not yet active') };

function grantCard(c, g, day, who) {
  const st = grantState(g, day), p = proj(c, g.project_id), open = c.state.openCards.has(g.id) ? ' open' : '';
  return `<details class="grant ${st}" data-card="${g.id}"${open}><summary><span class="tag ${st === 'active' ? 'opened' : 'closed'}">${GSTATE[st]}</span><b>${esc(who ? first(c, g.person_id) + ' · ' : '')}${esc(p ? p.name : g.project_id)}</b><small>${st === 'revoked' || st === 'expired' ? t('曾开放', 'opened') : t('开放', 'opens')} ${files(g.opens)}</small></summary>` +
    c.fact(t('文件夹', 'Folders'), esc(folderText(g.folders, 4))) + c.fact(t('从哪天起的资料', 'Material from'), g.history_from || t('项目开始', 'project start')) +
    c.fact(t('有效期', 'Valid'), t(`${g.valid_from} 至 ${g.valid_to || '不限'}`, `${g.valid_from} to ${g.valid_to || 'no end date'}`)) + c.fact(t('申请人', 'Requested by'), esc(g.requested_by ? nameOf(c, g.requested_by) : t('未记录', 'not recorded'))) +
    c.fact(t('操作人', 'Granted by'), esc(nameOf(c, g.granted_by))) + `<p class="why">${esc(g.reason || '')}</p>` +
    (g.revoked_by ? c.fact(t('收回', 'Withdrawn by'), `${esc(nameOf(c, g.revoked_by))} · ${g.valid_to}`) + `<p class="why">${esc(g.revoke_reason || '')}</p>` : '') +
    (g.files.length ? `<p class="files">${g.files.map((f) => `<span title="${esc(f.path)}">${esc(f.title)}</span>`).join('')}</p>` : '') +
    `<small class="gid">${g.id}${g.created_at ? t(' · 记录于 ', ' · recorded ') + g.created_at.slice(0, 10) : ''}</small>` +
    (st === 'active' || st === 'future' ? `<button class="mini warn" data-act="revoke" data-g="${g.id}">${t('收回…', 'Withdraw…')}</button>` : '') + '</details>';
}

// Panel block for the selected person: every project as member / former member / opened / closed, their grants,
// who is acting, and the colour key. rows: [{p, text}] from the view (its own count of floors or segments).
export function accessPanel(c, s, rows) {
  const day = c.dateOf(s.day), mine = c.state.acc?.[s.sel] || {}, text = Object.fromEntries(rows.map((r) => [r.p.id, r.text]));
  const order = { member: 0, opened: 1, former: 2, closed: 3 }, none = { status: 'closed', periods: [], grants: [] };
  const list = c.D.access_projects.filter((p) => p.files || mine[p.id]).map((p) => ({ p, a: mine[p.id] || { ...none, files: { total: p.files, seen: 0, receipt: 0, membership: 0, grant: 0 } } }))
    .filter(({ p, a }) => a.status !== 'closed' || (p.start || '') <= day).sort((x, y) => order[x.a.status] - order[y.a.status]);
  let h = `<h4>${t(`${s.su.name} 在 ${day} 看得到哪些项目的文件`, `Project files ${s.su.name} can see on ${day}`)}</h4>${c.state.accDay === day ? '' : `<p class="hint">${t('正在读取这一天…', 'Loading this day…')}</p>`}<div class="acc">`;
  for (const { p, a } of list) {
    const f = a.files, last = a.periods[a.periods.length - 1];
    let sub = '';
    if (a.status === 'member') sub = t(`${a.periods[0][0]} 起 · 看得到 ${f.seen}/${f.total} 份文件`, `since ${a.periods[0][0]} · sees ${f.seen} of ${f.total} ${pl(f.total, 'file')}`);
    else if (a.status === 'former') sub = t(`${a.periods[0][0]} 至 ${last[1]} · 看得到离开前的 ${f.seen} 份`, `${a.periods[0][0]} to ${last[1]} · sees ${f.seen} ${pl(f.seen, 'file')} from before leaving`);
    else if (a.status === 'opened') sub = a.grants.map((g) => t(`${folderText(g.folders)} · ${g.history_from || '项目开始'}起的资料 · 开放 ${g.opens} 份`,
      `${folderText(g.folders)} · material from ${g.history_from || 'project start'} · ${files(g.opens)} opened`)).join('<br>');
    else sub = p.files ? t(`${p.closed_at ? '已于 ' + p.closed_at + ' 结束 · ' : ''}${f.receipt ? `收到过其中 ${f.receipt} 份` : '默认不开放'}`,
      `${p.closed_at ? 'ended ' + p.closed_at + ' · ' : ''}${f.receipt ? `received ${f.receipt} of its ${pl(f.receipt, 'file')}` : 'closed by default'}`) : t('没有文件', 'no files');
    if (a.status === 'member' && a.grants.length) sub += t(`<br>另有开放 ${a.grants.map((g) => g.id + (g.revoked_by ? '（后来收回）' : '')).join('、')}，成员身份已包含`,
      `<br>Also granted ${a.grants.map((g) => g.id + (g.revoked_by ? ' (later withdrawn)' : '')).join(', ')}, already covered by membership`);
    const btn = a.status !== 'member' && p.files ? `<button class="mini" data-act="open" data-p="${p.id}">${a.status === 'opened' ? t('再开放', 'Open more…') : t('开放…', 'Open…')}</button>` : '';
    const rev = a.grants.filter((g) => !g.revoked_by).map((g) => `<button class="mini warn" data-act="revoke" data-g="${g.id}">${t('收回', 'Withdraw')} ${g.id}</button>`).join('');
    h += `<div class="acc-row ${a.status}"><div class="acc-top"><b>${esc(p.name)}</b><span class="tag ${a.status}">${STATUS[a.status]}</span>${text[p.id] ? `<small>${text[p.id]}</small>` : ''}</div><div class="acc-sub">${sub}</div>${btn || rev ? `<div class="acc-btns">${btn}${rev}</div>` : ''}</div>`;
  }
  const gs = (c.D.grants || []).filter((g) => g.person_id === s.sel);
  h += '</div>' + (gs.length ? `<h4>${t(`开放记录 · ${gs.length} 条`, `${pl(gs.length, 'Grant')} · ${gs.length}`)}</h4>` + gs.map((g) => grantCard(c, g, day)).join('') : '');
  return h + `<div class="legend" style="margin-top:12px"><span><i style="background:#6FB1FF"></i>${t('成员：项目的文件', 'Member: project files')}</span><span><i style="background:#4FE3CF"></i>${t('开放的文件夹', 'Opened folders')}</span><span><i style="background:#FFD08A"></i>${t('进行中的阶段', 'Phase in progress')}</span><span><i style="background:#3a4257"></i>${t('看不到', 'Not visible')}</span></div>` + actingNote(c);
}

// Every grant in the company (project views, nobody selected).
export function grantsPanel(c, s) {
  const gs = c.D.grants || [];
  return `<h4>${t(`管理员开放记录 · ${gs.length} 条`, `Admin grants · ${gs.length}`)}</h4>` + gs.map((g) => grantCard(c, g, c.dateOf(s.day), true)).join('') + actingNote(c);
}

function actingNote(c) {
  const a = c.D.acting_admin, role = (c.D.admins.find((x) => x.person_id === a) || {}).role || t('管理员', 'admin');
  const who = esc(a ? nameOf(c, a) : t('无', 'none')), title = esc(role.split(' (')[0]);
  return t(`<p class="hint note">默认不开放：项目成员看得到自己项目的文件；别人需要时，由项目负责人提出，管理员按文件夹开放。<br>操作人：<b>${who}</b>（${title}）。这一版没有登录，能打开本页的人都以她的身份操作。</p>`,
    `<p class="hint note">Closed by default: project members see their own projects’ files; when someone else needs them, a project lead asks and the admin opens chosen folders.<br>Acting admin: <b>${who}</b> (${title}). This version has no login: anyone who can open this page acts as her.</p>`);
}

// The latest "updating <name>'s page" line, shown at the top of the panel after a change.
export function exportNotice(c) {
  const u = c.state.exportUser; if (!u) return '';
  const st = (c.state.exports || {})[u] || { state: 'queued' }, n = esc(first(c, u));
  if (st.state === 'done') return `<p class="notice">${t(`${n} 的个人页面已更新（${st.seconds} 秒）`, `${n}’s page is updated (${st.seconds} s)`)} · <a href="/u/${u}/" target="_blank">${t('打开', 'Open')} ↗</a></p>`;
  if (st.state === 'failed') return `<p class="notice warn">${t(`${n} 的个人页面没有更新成功：`, `${n}’s page could not be updated: `)}${esc(st.error || '')}</p>`;
  return `<p class="notice"><i class="spin"></i>${t(`正在更新 ${n} 的个人页面…`, `Updating ${n}’s page…`)}</p>`;
}

// ---------- the form: a glass dialog, not redrawn by the views ----------
const modal = document.getElementById('modal'), veil = document.getElementById('veil');
let F = null, C = null, timer = 0;
function close() { modal.hidden = veil.hidden = true; F = null; }
veil.addEventListener('click', close);
addEventListener('keydown', (e) => { if (e.key === 'Escape' && F) close(); });

export function pickProject(c, pid) { const a = c.state.acc?.[c.state.sel]?.[pid]; if (c.state.sel && proj(c, pid)?.files && a?.status !== 'member') openForm(c, pid); }

function openForm(c, pid) {
  const p = proj(c, pid), day = c.dateOf(c.state.day), u = c.state.sel; C = c;
  F = { kind: 'open', p, u, sel: new Set(), v: { history_from: p.start || '', valid_from: day, valid_to: '', requested_by: p.leads.find((x) => x !== u) || '', reason: '' } };
  const roots = new Set(p.folders.map(([f]) => f.split('/')[0])), single = roots.size === 1;
  const tree = p.folders.filter(([f]) => !(single && !f.includes('/'))).map(([f, n]) => { const d = f.split('/').length - (single ? 2 : 1);
    return `<label class="fold" style="padding-left:${8 + d * 16}px" title="${esc(f)}"><input type="checkbox" data-f="${esc(f)}"><span>${esc(single || f.includes('/') ? leaf(f) : f)}</span><small>${files(n)}</small></label>`; }).join('');
  const leads = p.leads.map((id) => `<option value="${id}" ${id === F.v.requested_by ? 'selected' : ''} ${id === u ? 'disabled' : ''}>${esc(nameOf(c, id))}</option>`).join('');
  const leadNames = p.leads.map((x) => nameOf(c, x));
  modal.innerHTML = `<h3>${t(`把 ${esc(p.name)} 的文件夹开放给 ${esc(c.users[c.uidx[u]].name)}`, `Open folders of ${esc(p.name)} to ${esc(c.users[c.uidx[u]].name)}`)}</h3><p class="sub">${esc(p.plain)}${t(p.closed_at ? ` · 已于 ${p.closed_at} 结束` : '', p.closed_at ? ` · ended ${p.closed_at}` : '')} · ${t(`负责人 ${esc(leadNames.join('、') || '未记录')}`, `${pl(leadNames.length, 'Lead')}: ${esc(leadNames.join(', ') || 'not recorded')}`)}</p>
    <h4>${t('文件夹', 'Folders')}</h4><div class="folders"><label class="fold all"><input type="checkbox" data-f="*"><span>${t('整个项目（所有文件夹）', 'Whole project (every folder)')}</span><small>${files(p.files)}</small></label>${tree}</div>
    <div class="row2"><label>${t('从哪天起的资料', 'Material from')}<input type="date" data-k="history_from" value="${F.v.history_from}"></label><label>${t('申请人', 'Requested by')}<select data-k="requested_by"><option value="">${t('请选择', 'Choose…')}</option>${leads}</select></label></div>
    <div class="row2"><label>${t('有效期：从', 'Valid from')}<input type="date" data-k="valid_from" value="${F.v.valid_from}"></label><label>${t('到（可不填）', 'Until (optional)')}<input type="date" data-k="valid_to" value=""></label></div>
    <label>${t('理由', 'Reason')}<textarea data-k="reason" rows="3" placeholder="${t('写给以后看的人：为什么需要这些文件', 'For whoever reads this later: why these files are needed')}"></textarea></label>
    <div class="preview" id="pv">${t('先选文件夹', 'Choose folders first')}</div><p class="err" id="err"></p>
    <p class="sub">${t(`操作人：${esc(nameOf(c, c.D.acting_admin))}（管理员）。保存后立即生效，并更新 ${esc(first(c, u))} 的个人页面。`, `Acting admin: ${esc(nameOf(c, c.D.acting_admin))}. It takes effect as soon as it is saved, and ${esc(first(c, u))}’s page is updated.`)}</p>
    <div class="btns"><button data-act="cancel">${t('取消', 'Cancel')}</button><button class="primary" data-act="save" disabled>${t('开放', 'Open')}</button></div>`;
  modal.hidden = veil.hidden = false;
}

function openRevoke(c, gid) {
  const g = c.D.grants.find((x) => x.id === gid), p = proj(c, g.project_id), day = c.dateOf(c.state.day); C = c;
  const next = c.dateOf(c.dayOf(g.valid_from) + 1), end = day > g.valid_from ? day : next;
  F = { kind: 'revoke', g, v: { valid_to: end, revoke_reason: '' } };
  modal.innerHTML = `<h3>${t('收回', 'Withdraw')} ${g.id}</h3><p class="sub">${esc(p ? p.name : g.project_id)} · ${esc(folderText(g.folders, 4))} · ${t(`开放给 ${esc(nameOf(c, g.person_id))} · ${g.valid_from} 起`, `opened to ${esc(nameOf(c, g.person_id))} · from ${g.valid_from}`)}</p>
    <label>${t('从哪天起收回', 'Withdraw from')}<input type="date" data-k="valid_to" value="${end}" min="${next}" ${g.valid_to ? `max="${c.dateOf(c.dayOf(g.valid_to) - 1)}"` : ''}></label>
    <label>${t('理由', 'Reason')}<textarea data-k="revoke_reason" rows="3" placeholder="${t('例如：代班结束', 'For example: the cover period has ended')}"></textarea></label>
    <p class="sub">${t(`收回不删除记录：这条开放会留着，写上结束日、操作人（${esc(nameOf(c, c.D.acting_admin))}）和理由。从结束日起，${esc(first(c, g.person_id))} 不再看到它打开的 ${g.opens} 份文件。`,
      `Withdrawing deletes nothing: the grant stays, with its end date, the admin (${esc(nameOf(c, c.D.acting_admin))}) and the reason written on it. From the end date, ${esc(first(c, g.person_id))} no longer sees the ${files(g.opens)} it opened.`)}</p><p class="err" id="err"></p>
    <div class="btns"><button data-act="cancel">${t('取消', 'Cancel')}</button><button class="primary warn" data-act="save">${t('收回', 'Withdraw')}</button></div>`;
  modal.hidden = veil.hidden = false;
}

// Folders as sent: ticked ones not already covered by a ticked parent; null = the whole project.
const chosen = () => F.sel.has('*') ? null : [...F.sel].filter((f) => ![...F.sel].some((g) => g !== f && f.startsWith(g + '/')));
const body = () => ({ person_id: F.u, project_id: F.p.id, folders: chosen(), history_from: F.v.history_from || null, valid_from: F.v.valid_from, valid_to: F.v.valid_to || null });

function paintFolders() {
  for (const box of modal.querySelectorAll('[data-f]')) { const f = box.dataset.f, cover = f !== '*' && (F.sel.has('*') || [...F.sel].some((g) => f.startsWith(g + '/')));
    box.checked = F.sel.has(f) || cover; box.disabled = cover; box.parentElement.classList.toggle('on', box.checked); }
}
function schedulePreview() {
  clearTimeout(timer); const pv = modal.querySelector('#pv'), save = modal.querySelector('[data-act=save]'), f = chosen();
  if (f && !f.length) { pv.innerHTML = t('先选文件夹', 'Choose folders first'); save.disabled = true; return; }
  pv.innerHTML = `<span class="muted">${t('正在计算…', 'Working it out…')}</span>`;
  timer = setTimeout(() => C.api('preview', body()).then((r) => { if (!F || F.kind !== 'open') return; modal.querySelector('#err').textContent = '';
    pv.innerHTML = t(`<b>将向 ${esc(first(C, F.u))} 开放 ${r.opens} 份文件</b>${r.already ? `<span class="muted">（所选范围里另有 ${r.already} 份已经看得到）</span>` : ''}`,
      `<b>Opens ${files(r.opens)} to ${esc(first(C, F.u))}</b>${r.already ? ` <span class="muted">(${r.already} more in these folders ${r.already === 1 ? 'is' : 'are'} already visible to them)</span>` : ''}`) +
      (r.opens ? `<div class="files">${r.files.map((x) => `<span title="${esc(x.path)}">${esc(x.title)} <small>${t(`${x.first_seen.slice(0, 10)} 起`, `from ${x.first_seen.slice(0, 10)}`)}</small></span>`).join('')}</div>` : `<div class="muted">${t('这次开放不会让他多看到任何文件。', 'This would not let them see any more files.')}</div>`);
    save.disabled = false; }).catch((e) => { pv.innerHTML = ''; modal.querySelector('#err').textContent = e.message; save.disabled = true; }), 180);
}
modal.addEventListener('change', (e) => { if (!F) return; const t = e.target;
  if (t.dataset.f) { t.checked ? F.sel.add(t.dataset.f) : F.sel.delete(t.dataset.f); paintFolders(); }
  if (t.dataset.k) F.v[t.dataset.k] = t.value;
  if (F.kind === 'open' && (t.dataset.f || ['history_from', 'valid_from', 'valid_to'].includes(t.dataset.k))) schedulePreview(); });
modal.addEventListener('input', (e) => { if (F && e.target.dataset.k) F.v[e.target.dataset.k] = e.target.value; });
modal.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b || !F) return;
  if (b.dataset.act === 'cancel') return close();
  if (b.dataset.act !== 'save') return;
  const kind = F.kind, req = kind === 'open' ? C.api('grants', { ...body(), requested_by: F.v.requested_by || null, reason: F.v.reason })
    : C.api(`grants/${F.g.id}/revoke`, { valid_to: F.v.valid_to, revoke_reason: F.v.revoke_reason });
  b.disabled = true; b.textContent = t('正在保存…', 'Saving…');
  req.then((r) => { close(); C.changed(r); }).catch((err) => { modal.querySelector('#err').textContent = err.message; b.disabled = false; b.textContent = kind === 'open' ? t('开放', 'Open') : t('收回', 'Withdraw'); }); });

// Panel buttons with data-act (main.js passes them here).
export function accessAction(c, d) { if (d.act === 'open') openForm(c, d.p); else if (d.act === 'revoke') openRevoke(c, d.g); }
