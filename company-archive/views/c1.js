import { projectFooting, facadeLines } from '../materials.js';
// C1 · Project towers. Glass buildings at night: one floor per phase, lit by what the selected person may see.
import { access, accessPanel, pickProject } from './access.js';
import { t } from './lang.js';
let c, towers = [], figures = [];
export default {
  name: t('项目楼层', 'Project towers'), idea: t('玻璃楼 · 夜景 · 逐层点亮', 'Glass towers · night · lit floor by floor'), theme: 'dark', camera: { t: [0, 2.4, .5], r: 36, th: 0, ph: .92 },
  build(ctx, g) { c = ctx; const { THREE, D, users, uidx, dayOf } = c;
    c.floorDisc(g, 13.5);
    D.projects.filter((p) => !p.ops && p.phases.length).slice(0, 8).forEach((p, i) => { const x = (i % 4 - 1.5) * 5.2, z = i < 4 ? -4 : 4.4, W = 2.4;
      const tg = new THREE.Group(); tg.position.set(x, 0, z); g.add(tg); projectFooting(tg, W); let y = .13; const floors = [];
      p.phases.forEach((ph) => { const s = dayOf(ph.start), e = dayOf(ph.end), h = Math.min(1.5, Math.max(.32, Math.sqrt(e - s + 1) * .13)), geo = new THREE.BoxGeometry(W, h, W);
        const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x6FB1FF, emissive: 0x6FB1FF, emissiveIntensity: .2, transparent: true, opacity: .4, roughness: .25, metalness: .2 }));
        const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geo), c.lineMat(0xEEF2FA, .5)); mesh.position.y = edge.position.y = y + h / 2; mesh.userData.project = p.id; tg.add(mesh, edge);
        facadeLines(mesh, W, h, c.lineMat(0xaee0ff, .46));
        floors.push({ s, e, mesh, edge }); y += h + .06; });
      const tw = { p, floors, lb: c.label(new THREE.Vector3(x, y + .75, z), 'title') }; towers.push(tw);
      p.members.forEach((m, j) => { const a = Math.PI * .5 + (j - (p.members.length - 1) / 2) * .5;
        figures.push({ ...c.person(g, users[uidx[m.id]], { x: x + Math.cos(a) * 2.2, z: z + Math.sin(a) * 2.2, scale: .85 }), t: tw, id: m.id, s: dayOf(m.start), e: m.end ? dayOf(m.end) : 999 }); }); });
  },
  update(s) { const { day, sel } = s;
    towers.forEach((tw) => { let visible = 0, reached = 0; const a = access(c, tw.p, sel);
      tw.floors.forEach((f) => { const started = f.s <= day, current = started && f.e >= day, lv = a.level(f.s, f.e); if (started) { reached++; if (lv) visible++; }
        const m = f.mesh.material; f.mesh.visible = started && lv > 0; f.edge.material.opacity = !started ? .1 : lv === 0 ? .14 : .6; f.edge.material.color.setHex(started && lv === 1 ? 0x4FE3CF : 0xEEF2FA);
        const hue = lv === 1 ? 0x4FE3CF : current ? 0xFFD08A : 0x6FB1FF; m.color.setHex(hue); m.emissive.setHex(hue); m.opacity = lv === 1 ? .16 : current ? .7 : .42; m.emissiveIntensity = lv === 1 ? .1 : current ? .55 : .2; });
      tw.state = { visible, reached, ...a };
      tw.lb.set(`${tw.p.name}<small>${sel ? t((a.member ? '成员' : a.open ? '已开放' : '未开放') + ' · ' + visible + '/' + reached + ' 层', `${a.member ? 'member' : a.open ? 'opened' : 'closed'} · ${visible}/${reached} floors`)
        : t(reached + '/' + tw.floors.length + ' 阶段', `${reached}/${tw.floors.length} phases`)}</small>`, sel && !visible ? 'dim' : ''); });
    figures.forEach((f) => { f.group.visible = f.s <= day && f.e >= day && f.t.floors[0].s <= day + 14; c.setRing(f, f.id === sel); });
  },
  pick(d) { if (d.project) pickProject(c, d.project); },
  panel(s) { const { fmt, fact } = c;
    return t('<p>一栋楼是一个项目，一层是一个阶段，金色是进行中的阶段。选一个人，楼层按这个人能看到多少来点亮；这里也是公司调整可见范围的地方。</p>',
      '<p>Each tower is a project and each floor a phase; gold is the phase in progress. Choose a person and the floors light up by how much of each that person can see. This is also where the company changes who can see what.</p>') +
      (s.su ? accessPanel(c, s, towers.map((tw) => ({ p: tw.p, text: t(`${tw.state.visible}/${tw.state.reached} 层`, `${tw.state.visible}/${tw.state.reached} floors`), ...tw.state })))
        : `<h4>${t('到这一天', 'Up to this day · phases · records')}</h4>` + towers.map((tw) => fact(tw.p.name, t(`${tw.state.reached}/${tw.floors.length} 阶段 · ${fmt(tw.p.records)} 条`, `${tw.state.reached}/${tw.floors.length} · ${fmt(tw.p.records)}`))).join('') + t('<p class="hint">在左侧选一个人（例如 Kai 或 Noah），查看并调整这个人的可见范围。</p>', '<p class="hint">Choose a person on the left (Kai or Noah, for example) to see and change what they can see.</p>')); },
};
