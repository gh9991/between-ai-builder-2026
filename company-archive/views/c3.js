// C3 · Project tracks. Time runs left to right; every project is a lit track made of its phases. A curtain of light
// marks today, and people stand on the tracks of the projects they are on, so playing time shows them moving
// between projects.
import { access, accessPanel, pickProject } from './access.js';
import { t, pl } from './lang.js';
let c, tracks = [], figures = [], curtain;
const X0 = -15, X1 = 15, GAP = 1.75;
const xOf = (d) => X0 + (X1 - X0) * Math.min(394, Math.max(0, d)) / 394;
export default {
  name: t('项目轨道', 'Project tracks'), idea: t('时间轨道 · 光幕 · 人在项目之间移动', 'Time tracks · a curtain of light · people moving between projects'), theme: 'dark', camera: { t: [-2.5, 0, 1], r: 56, th: .12, ph: .72 }, still: true,
  build(ctx, g) { c = ctx; const { THREE, D, users, uidx, dayOf } = c;
    const list = D.projects.filter((p) => !p.ops).sort((a, b) => dayOf(a.start) - dayOf(b.start)), n = list.length;
    const base = new THREE.Mesh(new THREE.BoxGeometry(X1 - X0 + 4, .1, n * GAP + 2), new THREE.MeshStandardMaterial({ color: 0x0B1020, roughness: .9, metalness: .2 })); base.position.y = -.08; g.add(base);
    list.forEach((p, i) => { const z = (i - (n - 1) / 2) * GAP, segs = [];
      const last = p.phases.length ? Math.max(...p.phases.map((ph) => dayOf(ph.end))) : Math.max(...p.members.map((m) => m.end ? dayOf(m.end) : 394));
      const spans = p.phases.length ? p.phases.map((ph) => [dayOf(ph.start), dayOf(ph.end)]) : [[dayOf(p.start), last]];
      spans.sort((a, b) => a[0] - b[0]).forEach(([s, e], k) => { if (e < 0) return; const x0 = xOf(s), x1 = Math.max(x0 + .12, xOf(e + 1) - .05);
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, .16, .8), new THREE.MeshStandardMaterial({ color: 0x101a33, emissive: 0x6FB1FF, emissiveIntensity: .5, roughness: .4, transparent: true }));
        mesh.position.set((x0 + x1) / 2, .08, z); mesh.userData.project = p.id; g.add(mesh); segs.push({ s, e, mesh, k }); });
      const rail = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(X0, .01, z), new THREE.Vector3(X1, .01, z)]), c.lineMat(0xEEF2FA, .1)); g.add(rail);
      const tw = { p, z, segs, s: Math.max(0, dayOf(p.start)), last, lb: c.label(new THREE.Vector3(X0 - .6, .3, z), 'plain') }; tw.lb.el.style.cssText += 'transform:translate(-100%,-50%);font-size:11px;color:var(--ink)'; tracks.push(tw);
      p.members.forEach((m) => figures.push({ ...c.person(g, users[uidx[m.id]], { z, face: Math.PI / 2, scale: .72 }), t: tw, id: m.id, s: dayOf(m.start), e: m.end ? dayOf(m.end) : 999 })); });
    curtain = new THREE.Mesh(new THREE.PlaneGeometry(n * GAP + 1.4, 3.4), new THREE.MeshBasicMaterial({ color: 0xFFD08A, transparent: true, opacity: .1, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    curtain.rotation.y = Math.PI / 2; curtain.position.y = 1.7; g.add(curtain);
    const edge = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, -1.69, -(n * GAP + 1.4) / 2), new THREE.Vector3(0, -1.69, (n * GAP + 1.4) / 2)]), c.lineMat(0xFFD08A, .9)); edge.rotation.y = -Math.PI / 2; curtain.add(edge);
    c.D.months.forEach((mo, m) => { if (m % 2 === 1) c.label(new THREE.Vector3(xOf(dayOf(mo + '-01')), 0, n / 2 * GAP + 1.2), 'plain').set(mo.replace('-', '.')); });
  },
  update(s) { const { day, sel } = s, x = xOf(day); curtain.position.x = x;
    tracks.forEach((tw) => { const a = access(c, tw.p, sel); let visible = 0, reached = 0;
      tw.segs.forEach((f) => { const started = f.s <= day, current = started && f.e >= day, lv = a.level(f.s, f.e), m = f.mesh.material; if (started) { reached++; if (lv) visible++; }
        const hue = !started ? 0x6FB1FF : lv === 0 ? 0x2a3550 : lv === 1 ? 0x4FE3CF : current ? 0xFFD08A : 0x6FB1FF; m.emissive.setHex(hue);
        m.emissiveIntensity = !started ? .06 : lv === 0 ? .7 : current ? 1 : lv === 1 ? .45 : .5 + (f.k % 2) * .25; m.opacity = started ? 1 : .5; f.mesh.scale.y = current && lv ? 1.8 : 1; });
      tw.state = { visible, reached, ...a }; const closed = tw.last < day;
      tw.lb.set(`${tw.p.name}<small>${sel ? (a.member ? t('成员', 'member') : a.open ? t('已开放', 'opened') : t('未开放', 'closed')) : closed ? t('已结束', 'ended') : tw.s > day ? t('未开始', 'not started') : t('进行中', 'in progress')}</small>`, (sel && !visible) || (!sel && tw.s > day) ? 'dim' : ''); });
    const queue = new Map();
    figures.forEach((f) => { const on = f.s <= day && f.e >= day && f.t.s <= day + 14 && f.t.last >= day; f.group.visible = on; if (!on) return;
      const k = queue.get(f.t) || 0; queue.set(f.t, k + 1); f.group.position.x = x - .55 - k * .62; f.group.position.y = .16; c.setRing(f, f.id === sel); });
  },
  pick(d) { if (d.project) pickProject(c, d.project); },
  panel(s) { const { users, fact } = c, { day } = s, live = tracks.filter((tw) => tw.s <= day && tw.last >= day);
    let h = t('<p>时间从左到右，每个项目是一条发光的轨道，一段是一个阶段。金色光幕是今天；人站在自己正在做的项目上。按回放，可以看到人随着项目开始、结束和调配，在轨道之间移动。</p>',
      '<p>Time runs left to right; each project is a lit track and each segment a phase. The gold curtain is today, and people stand on the projects they are working on. Press Replay to watch them move between tracks as projects start, end and change hands.</p>');
    if (s.su) { const mineNow = figures.filter((f) => f.id === s.sel && f.group.visible).map((f) => f.t.p.name);
      h += t(`<h4>${s.su.name} 这一天在做</h4><p>${mineNow.length ? mineNow.join('、') : '没有登记在任何项目上'}</p>`, `<h4>${s.su.name} on this day</h4><p>${mineNow.length ? 'Working on ' + mineNow.join(', ') : 'Not on any project'}</p>`) + accessPanel(c, s, tracks.map((tw) => ({ p: tw.p, text: t(`${tw.state.visible}/${tw.state.reached} 段`, `${tw.state.visible}/${tw.state.reached} segments`), ...tw.state }))); }
    else h += `<h4>${t('这一天', 'This day')}</h4>` + fact(t('进行中的项目', 'Projects in progress'), live.length) + fact(t('已结束', 'Ended'), tracks.filter((tw) => tw.last < day).length) + fact(t('未开始', 'Not started'), tracks.filter((tw) => tw.s > day).length) +
      `<h4>${t('人手最多的项目', 'Most people on a project')}</h4>` + live.map((tw) => [tw.p.name, figures.filter((f) => f.t === tw && f.group.visible).length]).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([n, v]) => fact(n, t(v + ' 人', `${v} ${pl(v, 'person', 'people')}`))).join('') + t('<p class="hint">这里只画九位用户；项目上的其他同事没有画出来。</p>', '<p class="hint">Only the nine users are drawn; other colleagues on these projects are not.</p>');
    return h; },
};
