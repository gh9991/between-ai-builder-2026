import { archiveGlass } from '../materials.js';
// C5 · Constellations. Projects hang like stars around the studio; people stand in the middle. A thread of light joins
// a person to each project they are on, brighter the more of its records they have seen. A ring round each star fills
// as its phases pass. It shows who is tied to what, and how a new person's threads appear.
import { access, accessPanel, pickProject } from './access.js';
import { t, pl } from './lang.js';
let c, stars = [], people = {}, links = [];
export default {
  name: t('项目星座', 'Constellations'), idea: t('人与项目的连线 · 星环是进度 · 悬浮', 'Threads between people and projects · rings show progress · floating'), theme: 'dusk', camera: { t: [0, 3.4, 0], r: 46, th: .3, ph: 1.15 },
  build(ctx, g) { c = ctx; const { THREE, D, users, uidx, dayOf } = c;
    const floor = new THREE.Mesh(new THREE.CircleGeometry(8, 96), new THREE.MeshStandardMaterial({ color: 0x1a1236, roughness: .4, metalness: .5, transparent: true, opacity: .8 })); floor.rotation.x = -Math.PI / 2; g.add(floor); g.add(c.ringMesh(8, 0xFFD08A, .3));
    users.forEach((u, i) => { const a = i / users.length * Math.PI * 2, x = Math.cos(a) * 5.2, z = Math.sin(a) * 5.2;
      people[u.id] = { ...c.person(g, u, { x, z, face: Math.atan2(x, z) }), x, z, lb: c.label(new THREE.Vector3(x, 1.6, z)) }; });
    const list = D.projects.filter((p) => !p.ops), n = list.length;
    list.forEach((p, i) => { const a = i / n * Math.PI * 2 + .2, R = 13.5 + (i % 2) * 2.2, pos = new THREE.Vector3(Math.cos(a) * R, 4.2 + Math.sin(i * 2.4) * 2.4, Math.sin(a) * R), size = .25 + Math.sqrt(p.records) * .03;
      const node = new THREE.Group(); node.position.copy(pos); g.add(node);
      const core = new THREE.Mesh(new THREE.SphereGeometry(size, 24, 18), new THREE.MeshStandardMaterial({ color: 0x1a1f3a, emissive: 0x6FB1FF, emissiveIntensity: .9, roughness: .4 })); core.userData.project = p.id; node.add(core);
      const shell = new THREE.Mesh(new THREE.SphereGeometry(size * 1.42, 32, 24), archiveGlass());
      shell.userData.project = p.id; node.add(shell);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: c.dotTexture(), color: 0x6FB1FF, transparent: true, opacity: .35, depthWrite: false, blending: THREE.AdditiveBlending })); halo.scale.setScalar(size * 3.6); node.add(halo);
      const track = new THREE.Mesh(new THREE.TorusGeometry(size + .35, .012, 6, 64), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .2 })); node.add(track);
      const prog = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0xFFD08A })); node.add(prog);
      const spans = p.phases.length ? p.phases.map((ph) => [dayOf(ph.start), dayOf(ph.end)]) : [[dayOf(p.start), Math.max(...p.members.map((m) => m.end ? dayOf(m.end) : 394))]];
      const st = { p, node, core, halo, track, prog, size, pos, spans, s: Math.min(...spans.map((x) => x[0])), e: Math.max(...spans.map((x) => x[1])), phase: i, lb: c.label(pos.clone().add(new THREE.Vector3(0, size + .9, 0)), 'title') }; stars.push(st);
      p.members.forEach((m) => { const line = new THREE.Line(new THREE.BufferGeometry(), c.lineMat(0xFFD08A, .4)); g.add(line); links.push({ line, st, id: m.id, s: dayOf(m.start), e: m.end ? dayOf(m.end) : 999, w: (p.by_user[m.id] || 0) / Math.max(1, p.records) }); });
      users.forEach((u) => { if (p.members.some((m) => m.id === u.id)) return; const line = new THREE.Line(new THREE.BufferGeometry(), c.lineMat(0x4FE3CF, .5)); g.add(line); links.push({ line, st, id: u.id, grant: true }); }); });
    links.forEach((l) => { const p = people[l.id], a = new THREE.Vector3(p.x, 1.25, p.z), b = l.st.pos, mid = a.clone().lerp(b, .5); mid.y += 1.6; l.line.geometry.setFromPoints(new THREE.QuadraticBezierCurve3(a, mid, b).getPoints(32)); });
  },
  tick(dt, t) { for (const st of stars) { st.node.position.y = st.pos.y + Math.sin(t * .5 + st.phase) * .12; st.track.rotation.x = st.prog.rotation.x = 1.2 + Math.sin(t * .2 + st.phase) * .15; } },
  update(s) { const { THREE, users, fmt } = c, { day, sel, mine } = s;
    stars.forEach((st) => { const a = access(c, st.p, sel), started = st.s <= day, closed = st.e < day, frac = Math.min(1, Math.max(0, (day - st.s) / Math.max(1, st.e - st.s)));
      let visible = 0, reached = 0; st.spans.forEach(([x, y]) => { if (x <= day) { reached++; if (a.level(x, y)) visible++; } });
      const seen = !sel || visible > 0, hue = !seen ? 0x3a3560 : sel && !a.member ? 0x4FE3CF : closed ? 0x8B8CF0 : 0x6FB1FF;
      st.node.visible = started; st.core.material.emissive.setHex(hue); st.core.material.emissiveIntensity = seen ? (closed ? .5 : 1) : .25; st.halo.material.color.setHex(hue); st.halo.material.opacity = seen ? (closed ? .18 : .4) : .05;
      st.prog.geometry.dispose(); st.prog.geometry = new THREE.TorusGeometry(st.size + .35, .035, 6, 64, Math.max(.02, frac * Math.PI * 2)); st.prog.visible = seen;
      st.state = { visible, reached, ...a }; st.lb.hidden = !started;
      st.lb.set(`${st.p.name}<small>${sel ? (a.member ? t('成员', 'member') : a.open ? t('已开放', 'opened') : t('未开放', 'closed')) : closed ? t('已结束', 'ended') : Math.round(frac * 100) + '%'}</small>`, seen ? '' : 'dim'); });
    links.forEach((l) => { const here = users[c.uidx[l.id]].join <= day, mineSel = !sel || sel === l.id;
      if (l.grant) { l.line.visible = sel === l.id && access(c, l.st.p, l.id).open && l.st.s <= day; l.line.material.opacity = .6; return; }
      l.line.visible = here && l.s <= day && l.e >= day && l.st.s <= day && l.st.e >= day - 0; l.line.material.opacity = mineSel ? .25 + .75 * Math.min(1, l.w * 1.3) : .04; });
    users.forEach((u, i) => { const p = people[u.id], here = u.join <= day, on = sel === u.id; p.group.visible = here; c.setRing(p, on);
      const count = links.filter((l) => !l.grant && l.id === u.id && l.line.visible).length;
      p.lb.set(here ? `${u.name.split(' ')[0]}<small>${t(`${count} 个项目`, `${count} ${pl(count, 'project')}`)}</small>` : `${u.name.split(' ')[0]}<small>${t(`${u.joined.slice(5)} 入职`, `joins ${u.joined.slice(5)}`)}</small>`, on ? 'on' : sel ? 'dim' : ''); });
  },
  pick(d) { if (d.project) pickProject(c, d.project); },
  panel(s) { const { users, fact } = c, { day } = s, live = stars.filter((st) => st.s <= day && st.e >= day);
    let h = t('<p>项目像星星一样悬在事务所四周，人站在中间。一条光线把人和他正在做的项目连起来，他看过这个项目的记录越多，线越亮。星星外面的金环随着阶段推进慢慢合拢；结束的项目变成暗紫色。</p>',
      '<p>Projects hang like stars around the studio, with the people standing in the middle. A thread of light joins each person to the projects they are on, brighter the more of that project’s records they have seen. The gold ring round each star closes as its phases pass; finished projects turn dark violet.</p>');
    if (s.su) h += accessPanel(c, s, stars.filter((st) => st.s <= day).map((st) => ({ p: st.p, text: t(`${st.state.visible}/${st.state.reached} 段`, `${st.state.visible}/${st.state.reached} segments`), ...st.state }))) + t('<p class="hint">青色的线是公司额外开放给他的项目。</p>', '<p class="hint">Cyan threads lead to projects the company has opened to them as well.</p>');
    else h += `<h4>${t('这一天', 'This day')}</h4>` + fact(t('进行中的项目', 'Projects in progress'), live.length) + fact(t('已结束', 'Ended'), stars.filter((st) => st.e < day).length) + `<h4>${t('每个人手上的项目数', 'Projects per person')}</h4>` +
      users.filter((u) => u.join <= day).map((u) => [u.name, links.filter((l) => !l.grant && l.id === u.id && l.line.visible).length]).sort((a, b) => b[1] - a[1]).map(([n, v]) => fact(n, v)).join('') + t('<p class="hint">只统计数据库里登记的项目成员身份。Laura 和 Noah 在 2026 年 7 月 Quay Street 结束后没有登记的项目。</p>', '<p class="hint">Counts only project memberships recorded in the database. Laura and Noah have no recorded project after Quay Street ended in July 2026.</p>');
    return h; },
};
