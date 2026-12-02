// C2 · Blueprint. A drawing sheet seen in axonometric: every project is a white line drawing of a building, one storey
// per phase, and a storey is as wide as the number of records filed in that phase. What a chosen person may not
// see stays as a faint outline.
import { access, accessPanel, pickProject } from './access.js';
import { t } from './lang.js';
let c, blocks = [], figures = [];
const INK = 0xEAF3FF, PITCH = 7.4;
export default {
  name: t('蓝图轴测', 'Blueprint'), idea: t('蓝图 · 白线 · 轴测图', 'Blueprint · white lines · axonometric'), theme: 'blue', camera: { t: [0, 1.5, 0], r: 175, th: Math.PI / 4, ph: .96, fov: 11 }, still: true,
  build(ctx, g) { c = ctx; const { THREE, D, users, uidx, dayOf } = c;
    const grid = []; for (let i = -24; i <= 24; i++) { grid.push(i * 1.2, 0, -28.8, i * 1.2, 0, 28.8, -28.8, 0, i * 1.2, 28.8, 0, i * 1.2); }
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(grid, 3)); g.add(new THREE.LineSegments(gg, c.lineMat(INK, .07)));
    const list = D.projects.map((p, i) => ({ p, i })).filter(({ p }) => !p.ops && p.phases.length).slice(0, 12);
    list.forEach(({ p, i: pi }, n) => { const x = (n % 4 - 1.5) * PITCH, z = (Math.floor(n / 4) - 1) * PITCH;
      const days = D.recs.filter((r) => r[2] === pi).map((r) => r[0]); let y = 0; const floors = [];
      // plot outline and a dimension line with ticks
      const plot = [-2.6, 0, -2.6, 2.6, 0, -2.6, 2.6, 0, -2.6, 2.6, 0, 2.6, 2.6, 0, 2.6, -2.6, 0, 2.6, -2.6, 0, 2.6, -2.6, 0, -2.6, -2.6, 0, 3.1, 2.6, 0, 3.1, -2.6, 0, 2.95, -2.6, 0, 3.25, 2.6, 0, 2.95, 2.6, 0, 3.25].map((v, k) => v + [x, 0, z][k % 3]);
      const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(plot, 3)); g.add(new THREE.LineSegments(pg, c.lineMat(INK, .35)));
      p.phases.forEach((ph) => { const s = dayOf(ph.start), e = dayOf(ph.end), n = days.filter((d) => d >= s && d <= e).length, w = Math.min(4.6, 1.1 + Math.sqrt(n) * .34), h = Math.min(1.3, Math.max(.3, Math.sqrt(e - s + 1) * .12));
        const geo = new THREE.BoxGeometry(w, h, w), fill = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: INK, transparent: true, opacity: .1, depthWrite: false }));
        const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geo), c.lineMat(INK, .9)); fill.position.set(x, y + h / 2, z); edge.position.copy(fill.position); fill.userData.project = p.id; g.add(fill, edge);
        floors.push({ s, e, fill, edge, n }); y += h; });
      const b = { p, floors, lb: c.label(new THREE.Vector3(x - 2.6, 0, z + 3.3), 'plain') }; b.lb.el.style.cssText += 'transform:none;font-size:11px;color:var(--ink)'; blocks.push(b);
      p.members.forEach((m, j) => figures.push({ ...c.person(g, users[uidx[m.id]], { x: x + 3.1, z: z + 2.2 - j * .85, face: Math.PI / 4, scale: .8 }), b, id: m.id, s: dayOf(m.start), e: m.end ? dayOf(m.end) : 999 })); });
    c.label(new THREE.Vector3(-PITCH * 1.5 - 2.6, 0, PITCH + 5.6), 'plain').set(t('PALM TREE ARCHITECTS · 项目总图 · 一层 = 一个阶段 · 层宽 = 该阶段的记录数', 'PALM TREE ARCHITECTS · site plan · storey = phase · width = records')).el.style.cssText += 'transform:none;letter-spacing:.12em';
  },
  update(s) { const { day, sel } = s;
    blocks.forEach((b) => { const a = access(c, b.p, sel); let visible = 0, reached = 0, recs = 0;
      b.floors.forEach((f) => { const started = f.s <= day, current = started && f.e >= day, lv = a.level(f.s, f.e); if (started) { reached++; if (lv) { visible++; recs += f.n; } }
        f.fill.visible = started && lv > 0; f.fill.material.color.setHex(current ? 0xFFE3A8 : lv === 1 ? 0x4FE3CF : INK); f.fill.material.opacity = current ? .55 : lv === 1 ? .1 : .16;
        f.edge.material.opacity = !started ? .1 : lv === 0 ? .16 : .95; f.edge.material.color.setHex(started && lv === 1 ? 0x7CF0E0 : current && lv ? 0xFFE3A8 : INK); });
      b.state = { visible, reached, ...a };
      b.lb.set(`${b.p.name}<small>${sel ? t((a.member ? '成员' : a.open ? '已开放' : '未开放') + ' ' + visible + '/' + reached, `${a.member ? 'member' : a.open ? 'opened' : 'closed'} ${visible}/${reached}`)
        : t(reached + '/' + b.floors.length + ' 阶段', `${reached}/${b.floors.length} phases`)}</small>`, sel && !visible ? 'dim' : ''); });
    figures.forEach((f) => { f.group.visible = f.s <= day && f.e >= day && f.b.floors[0].s <= day + 14; c.setRing(f, f.id === sel); });
  },
  pick(d) { if (d.project) pickProject(c, d.project); },
  panel(s) { const { fmt, fact } = c;
    return t('<p>一张摊开的总图：每个项目画成一栋白线建筑，一层是一个阶段，层越宽，这个阶段留下的记录越多，所以每栋楼的轮廓都不一样。黄色是进行中的阶段；看不到的部分只剩淡淡的轮廓。</p>',
      '<p>A drawing sheet laid out flat: each project is drawn as a white-line building with one storey per phase, and the wider a storey, the more records that phase left, so every building has its own outline. Yellow is the phase in progress; what cannot be seen stays a faint outline.</p>') +
      (s.su ? accessPanel(c, s, blocks.map((b) => ({ p: b.p, text: t(`${b.state.visible}/${b.state.reached} 层`, `${b.state.visible}/${b.state.reached} storeys`), ...b.state })))
        : `<h4>${t('到这一天', 'Up to this day · phases · records')}</h4>` + blocks.map((b) => fact(b.p.name, t(`${b.state.reached}/${b.floors.length} 阶段 · ${fmt(b.p.records)} 条`, `${b.state.reached}/${b.floors.length} · ${fmt(b.p.records)}`))).join('') + t('<p class="hint">在左侧选一个人，查看并调整这个人的可见范围。</p>', '<p class="hint">Choose a person on the left to see and change what they can see.</p>')); },
};
