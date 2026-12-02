import { paperGrain } from '../materials.js';
// C4 · Contour model. A plywood site model: each project is a hill built from stacked contour plates, one plate per
// phase, the first phase at the bottom. A plate is as wide as the records still to come from that phase onward, so a
// big project is a broad hill. The plate of the phase in progress is terracotta.
import { access, accessPanel, pickProject } from './access.js';
import { t } from './lang.js';
let c, hills = [], figures = [];
const PLY = [0xe7cfa6, 0xdcc096], TH = .34;
function blob(THREE, r, seed) { const s = new THREE.Shape(), n = 40;
  for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, k = r * (1 + .1 * Math.sin(a * 3 + seed) + .06 * Math.sin(a * 5 + seed * 2.3)); i ? s.lineTo(Math.cos(a) * k, Math.sin(a) * k) : s.moveTo(Math.cos(a) * k, Math.sin(a) * k); }
  return s; }
export default {
  name: t('等高线沙盘', 'Contour model'), idea: t('胶合板模型 · 一层一个阶段 · 山越大记录越多', 'Plywood model · a plate per phase · bigger hill, more records'), theme: 'light', camera: { t: [0, .8, .5], r: 50, th: .4, ph: .86 },
  build(ctx, g) { c = ctx; const { THREE, D, users, uidx, dayOf } = c;
    const board = new THREE.Mesh(new THREE.BoxGeometry(34, .6, 25), new THREE.MeshStandardMaterial({ map: paperGrain(), color: 0xcfb287, roughness: .85 })); board.position.y = -.3; board.receiveShadow = board.castShadow = true; g.add(board);
    const table = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), new THREE.MeshStandardMaterial({ color: 0xE9E4D8, roughness: 1 })); table.rotation.x = -Math.PI / 2; table.position.y = -.6; table.receiveShadow = true; g.add(table);
    D.projects.map((p, i) => ({ p, i })).filter(({ p }) => !p.ops && p.phases.length).slice(0, 12).forEach(({ p, i: pi }, n) => { const x = (n % 4 - 1.5) * 7.8 + (Math.floor(n / 4) % 2 ? .9 : -.9), z = (Math.floor(n / 4) - 1) * 7.6;
      const days = D.recs.filter((r) => r[2] === pi).map((r) => r[0]), plates = [];
      p.phases.forEach((ph, k) => { const s = dayOf(ph.start), e = dayOf(ph.end), left = days.filter((d) => d >= s).length, r = .7 + Math.sqrt(left) * .17;
        const geo = new THREE.ExtrudeGeometry(blob(THREE, r, pi * 1.7 + k * .15), { depth: TH, bevelEnabled: false }); geo.rotateX(-Math.PI / 2);
        const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: PLY[k % 2], roughness: .8, transparent: true })); mesh.position.set(x, k * TH, z); mesh.castShadow = mesh.receiveShadow = true; mesh.userData.project = p.id; g.add(mesh);
        plates.push({ s, e, mesh, k }); });
      const h = { p, plates, r0: .7 + Math.sqrt(days.length) * .17, lb: c.label(new THREE.Vector3(x, p.phases.length * TH + 1.0, z), 'title') }; hills.push(h);
      p.members.forEach((m, j) => { const a = .6 + j * .75; figures.push({ ...c.person(g, users[uidx[m.id]], { x: x + Math.cos(a) * (h.r0 + .6), z: z + Math.sin(a) * (h.r0 + .6), face: Math.PI / 2 - a + Math.PI, scale: .8 }), h, id: m.id, s: dayOf(m.start), e: m.end ? dayOf(m.end) : 999 }); }); });
  },
  update(s) { const { day, sel } = s;
    hills.forEach((h) => { const a = access(c, h.p, sel); let visible = 0, reached = 0;
      h.plates.forEach((f) => { const started = f.s <= day, current = started && f.e >= day, lv = a.level(f.s, f.e), m = f.mesh.material; if (started) { reached++; if (lv) visible++; }
        f.mesh.visible = started; m.color.setHex(lv === 0 ? 0xefe9dc : lv === 1 ? 0x9fd3c7 : current ? 0xc2603f : PLY[f.k % 2]); m.opacity = lv === 0 ? .35 : 1; f.mesh.castShadow = lv > 0; });
      h.state = { visible, reached, ...a };
      h.lb.set(`${h.p.name}<small>${sel ? t((a.member ? '成员' : a.open ? '已开放' : '未开放') + ' ' + visible + '/' + reached, `${a.member ? 'member' : a.open ? 'opened' : 'closed'} ${visible}/${reached}`)
        : t(reached + '/' + h.plates.length + ' 阶段', `${reached}/${h.plates.length} phases`)}</small>`, sel && !visible ? 'dim' : ''); h.lb.hidden = !reached; });
    figures.forEach((f) => { f.group.visible = f.s <= day && f.e >= day && f.h.plates[0].s <= day; c.setRing(f, f.id === sel); });
  },
  pick(d) { if (d.project) pickProject(c, d.project); },
  panel(s) { const { fmt, fact } = c;
    return t('<p>一块胶合板沙盘：每个项目是一座用等高线板叠起来的小山，一层板是一个阶段，最早的阶段在最下面。山的底盘越大，项目留下的记录越多。赤陶色的那层是进行中的阶段；随着时间推进，山一层一层长高。</p>',
      '<p>A plywood site model: each project is a small hill of stacked contour plates, one plate per phase, the earliest at the bottom. The broader the base, the more records the project left. The terracotta plate is the phase in progress; as time moves on, the hills grow plate by plate.</p>') +
      (s.su ? accessPanel(c, s, hills.map((h) => ({ p: h.p, text: t(`${h.state.visible}/${h.state.reached} 层`, `${h.state.visible}/${h.state.reached} plates`), ...h.state }))).replace('#6FB1FF', '#e7cfa6').replace('#FFD08A', '#c2603f').replace('#3a4257', '#efe9dc').replace('#4FE3CF', '#9fd3c7')
        : `<h4>${t('到这一天', 'Up to this day · phases · records')}</h4>` + hills.filter((h) => h.state.reached).map((h) => fact(h.p.name, t(`${h.state.reached}/${h.plates.length} 阶段 · ${fmt(h.p.records)} 条`, `${h.state.reached}/${h.plates.length} · ${fmt(h.p.records)}`))).join('') + t('<p class="hint">每层板的宽度是“从这个阶段起还会产生多少记录”，所以越往上越小。</p>', '<p class="hint">Each plate is as wide as the records still to come from that phase on, so the plates get smaller towards the top.</p>')); },
};
