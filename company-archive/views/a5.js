import { paperGrain } from '../materials.js';
// A5 · Ink scroll. A long handscroll on rice paper: time runs along it, each project is a band, and every record is a
// drop of ink. Busy weeks pool into dark washes. For a chosen person the ink they never saw fades to a pale stain.
import { t } from './lang.js';
let c, ink, seen, people = {}, dateLine, scroll;
const L = 30, Hh = 8.4, Y0 = 1.3, Z = -3;
export default {
  name: t('水墨长卷', 'Ink scroll'), idea: t('宣纸 · 墨点成云 · 朱砂记今', 'Rice paper · ink pooling into clouds · vermilion marks today'), theme: 'ink', camera: { t: [-1.5, 4.4, -1], r: 46, th: .14, ph: 1.3 }, still: true,
  build(ctx, g) { c = ctx; const { THREE, D, users } = c, rows = D.projects.length;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(120, 80), new THREE.MeshStandardMaterial({ color: 0xF1ECDF, roughness: 1 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; g.add(floor);
    scroll = new THREE.Group(); scroll.position.set(0, 0, Z); scroll.rotation.x = -.1; g.add(scroll);
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(L + 1.6, Hh + 1.2), new THREE.MeshBasicMaterial({ map: paperGrain(), color: 0xFFFDF6, toneMapped: false })); paper.position.y = Y0 + Hh / 2; scroll.add(paper);
    for (const sx of [-1, 1]) { const rod = new THREE.Mesh(new THREE.CylinderGeometry(.22, .22, Hh + 2, 20), new THREE.MeshStandardMaterial({ color: 0x3a2a22, roughness: .6 })); rod.position.set(sx * (L / 2 + 1), Y0 + Hh / 2, .05); rod.castShadow = true; scroll.add(rod); }
    const make = (size, opacity) => { const n = D.recs.length, pos = new Float32Array(n * 3);
      D.recs.forEach((r, i) => { const row = r[2] < 0 ? rows - 1 : r[2]; pos.set([(r[0] / c.LAST - .5) * L + (Math.random() - .5) * .25, Y0 + Hh - (row + .5 + (Math.random() - .5) * .75) * (Hh / rows), .02], i * 3); });
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 4), 4));
      const p = new THREE.Points(geo, new THREE.PointsMaterial({ size, map: c.dotTexture(), vertexColors: true, transparent: true, opacity, depthWrite: false, toneMapped: false })); scroll.add(p); return p; };
    ink = make(.75, .5); seen = make(.3, 1);                                     // a soft wash under a sharper drop
    dateLine = new THREE.Mesh(new THREE.PlaneGeometry(.035, Hh + .6), new THREE.MeshBasicMaterial({ color: 0xC8372D })); dateLine.position.set(0, Y0 + Hh / 2, .04); scroll.add(dateLine);
    const seal = new THREE.Mesh(new THREE.PlaneGeometry(.5, .5), new THREE.MeshBasicMaterial({ color: 0xC8372D })); seal.position.set(L / 2 + .2, Y0 + .5, .04); scroll.add(seal);
    D.projects.forEach((p, row) => { const y = Y0 + Hh - (row + .5) * (Hh / rows); c.label(new THREE.Vector3(-L / 2 - 1.5, y + .2 + (y - Y0) * 0 , Z - (y) * .1), 'plain').set(p.name).el.style.transform = 'translate(-100%,0)'; });
    D.months.forEach((mo, m) => { if (m % 2 === 1) c.label(new THREE.Vector3((c.dayOf(mo + '-01') / c.LAST - .5) * L, Y0 - .35, Z + .1), 'plain').set(mo.replace('-', '.')); });
    users.forEach((u, i) => { const x = (i - 4) * 2.6, z = 3.6 + Math.abs(i - 4) * -.25;
      people[u.id] = { ...c.person(g, u, { x, z, face: Math.PI }), lb: c.label(new THREE.Vector3(x, 1.6, z)) }; });
  },
  update(s) { const { D, users, fmt } = c, { day, sel, si, mine } = s;
    for (const p of [ink, seen]) { const col = p.geometry.attributes.color;
      D.recs.forEach((r, i) => { const on = r[0] <= day, own = si < 0 || c.seenBy(r, si); col.setXYZW(i, .02, .02, .03, !on ? 0 : own ? 1 : p === ink ? .1 : 0); }); col.needsUpdate = true; }
    dateLine.position.x = (day / c.LAST - .5) * L;
    users.forEach((u, i) => { const p = people[u.id], here = u.join <= day, on = sel === u.id; p.group.visible = here; c.setRing(p, on);
      p.lb.set(here ? `${u.name}<small>${t(`${fmt(mine[i])} 条`, fmt(mine[i]))}</small>` : `${u.name}<small>${t(`${u.joined} 入职`, `joins ${u.joined}`)}</small>`, on ? 'on' : sel ? 'dim' : ''); });
  },
  panel(s) { const { D, fmt, fact } = c, { su, si, mine, stored, day } = s;
    let h = t('<p>一幅展开的手卷：时间沿着长卷从左到右，一行是一个项目，每条记录是一滴墨。往来密集的几周，墨点晕成一片深色。朱砂细线是今天。</p>',
      '<p>An unrolled handscroll: time runs left to right, one band per project, and each record is a drop of ink. In busy weeks the drops pool into a dark wash. The thin vermilion line is today.</p>');
    if (su) h += `<h4>${su.name} · ${su.roleName}</h4>` + fact(t('他看到的墨点', 'Ink drops they saw'), fmt(mine[si]) + ' / ' + fmt(stored)) + fact(t('入职日期', 'Joined'), su.joined) + t('<p class="hint">选中一个人后，他没有看到的记录褪成极淡的水痕，留在纸上但不再清晰。</p>', '<p class="hint">With a person chosen, the records they never saw fade to a pale water stain: still on the paper, no longer sharp.</p>');
    else h += `<h4>${t('到这一天', 'Up to this day')}</h4>` + fact(t('记录总数', 'Total records'), fmt(stored)) + fact(t('项目（行）', 'Projects (bands)'), D.projects.length) +
      t('<p class="hint">这一幅只用黑和朱砂两色，不区分记录类型，看的是疏密和节奏。</p>', '<p class="hint">Only black and vermilion here, so kinds of record are not told apart: what shows is density and rhythm.</p>');
    return h; },
};
