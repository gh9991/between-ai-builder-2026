// B4 · Palm grove. The studio is called Palm Tree, so each person is a palm at dawn. The trunk adds one ring a month
// (thicker in a busy month) and the crown has one frond per kind of record, as long as that kind is plentiful.
import { t } from './lang.js';
let c, trees = {};
const SEG = .42;
export default {
  name: t('棕榈林', 'Palm grove'), idea: t('晨光 · 一月一节 · 叶子是记录类型', 'Dawn · a trunk ring a month · a frond per kind of record'), theme: 'dawn', camera: { t: [0, 3.2, 0], r: 40, th: -.2, ph: 1.2 },
  build(ctx, g) { c = ctx; const { THREE, D, users, FAMILY } = c;
    const sand = new THREE.Mesh(new THREE.CylinderGeometry(19, 19.6, .5, 96), new THREE.MeshStandardMaterial({ color: 0xf2dfc2, roughness: 1 })); sand.position.y = -.25; sand.receiveShadow = true; g.add(sand);
    const water = new THREE.Mesh(new THREE.CircleGeometry(70, 64), new THREE.MeshStandardMaterial({ color: 0xbfdde4, roughness: .3, metalness: .2 })); water.rotation.x = -Math.PI / 2; water.position.y = -.45; g.add(water);
    [...users].sort((a, b) => D.totals[b.id] - D.totals[a.id]).forEach((u, i) => { const a = (i - 4) * .36 + .1 * (i % 2), r = 9.5 + (i % 3) * 2.6, x = Math.sin(a) * r * 1.1, z = -Math.cos(a) * r + 9, lean = (i % 2 ? 1 : -1) * (.06 + (i % 3) * .03);
      const tree = new THREE.Group(); tree.position.set(x, 0, z); g.add(tree); const segs = [];
      D.months.forEach((mo, m) => { const n = Object.values(D.seen[u.id][mo]).reduce((p, q) => p + q, 0), rad = .13 + Math.sqrt(n) * .016;
        const seg = new THREE.Mesh(new THREE.CylinderGeometry(rad * .88, rad, SEG, 14), new THREE.MeshStandardMaterial({ color: m % 2 ? 0xa9825c : 0x9a744f, roughness: .95 }));
        seg.position.set(Math.sin(m * .23) * lean * m * .5, SEG / 2 + m * SEG, 0); seg.castShadow = true; tree.add(seg); segs.push({ seg, n }); });
      const crown = new THREE.Group(); tree.add(crown);
      const fronds = FAMILY.map((f, fi) => { const pivot = new THREE.Group(); pivot.rotation.y = fi / FAMILY.length * Math.PI * 2 + i; crown.add(pivot);
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 8), new THREE.MeshStandardMaterial({ color: new THREE.Color(f.color).lerp(new THREE.Color(0x5f8f6a), .35), roughness: .8 })); leaf.castShadow = true;
        const arm = new THREE.Group(); arm.rotation.z = -.42; arm.add(leaf); pivot.add(arm); return { leaf, arm, fi }; });
      const nut = new THREE.Mesh(new THREE.SphereGeometry(.2, 12, 10), new THREE.MeshStandardMaterial({ color: 0x7a5a3c, roughness: .9 })); crown.add(nut);
      const ch = c.person(g, u, { x: x + 1.1, z: z + .9, face: -a * .6 });
      trees[u.id] = { tree, segs, crown, fronds, ch, phase: i * 1.7, lb: c.label(new THREE.Vector3(x + 1.1, 1.6, z + .9)) }; });
  },
  tick(dt, t) { for (const id in trees) { const tr = trees[id]; tr.crown.rotation.z = Math.sin(t * .8 + tr.phase) * .05; tr.crown.rotation.x = Math.cos(t * .6 + tr.phase) * .04; } },
  update(s) { const { D, users, FAMILY, famOfKind, fmt } = c, { day, sel, mine, month, monthPart } = s;
    users.forEach((u, i) => { const tr = trees[u.id], k = c.uidx[u.id], here = u.join <= day, on = sel === u.id, dim = sel && !on;
      let first = tr.segs.findIndex((x) => x.n > 0); if (first < 0) first = 99; let top = 0, last = null;
      tr.segs.forEach(({ seg }, m) => { const vis = m >= first && m <= month; seg.visible = vis; if (!vis) return; const part = m === month ? Math.max(.15, monthPart) : 1; seg.scale.y = part;
        seg.position.y = top + SEG * part / 2; top += SEG * part; last = seg; seg.material.transparent = true; seg.material.opacity = dim ? .25 : 1; seg.castShadow = !dim; });
      tr.tree.visible = here && !!last; if (last) tr.crown.position.set(last.position.x, top, 0);
      const fam = FAMILY.map(() => 0); D.recs.forEach((r) => { if (r[0] <= day && c.seenBy(r, k)) fam[famOfKind[r[1]]]++; });
      tr.fronds.forEach(({ leaf, fi }) => { const len = fam[fi] ? .5 + Math.sqrt(fam[fi]) * .1 : 0; leaf.visible = len > 0; leaf.scale.set(len, .07, .16 + len * .09); leaf.position.x = len * .92; leaf.material.transparent = true; leaf.material.opacity = dim ? .2 : 1; leaf.castShadow = !dim; });
      tr.ch.group.visible = here; c.setRing(tr.ch, on); tr.lb.set(`${u.name.split(' ')[0]}<small>${here ? fmt(mine[i]) : t(u.joined.slice(5) + ' 入职', `joins ${u.joined.slice(5)}`)}</small>`, on ? 'on' : dim ? 'dim' : ''); });
  },
  panel(s) { const { D, users, FAMILY, fmt, fact } = c, { su, si, mine, day } = s;
    let h = t('<p>事务所叫 Palm Tree，所以每个人是一棵棕榈。树干一个月长一节，忙的月份那一节更粗；树冠有六片叶子，一片是一类记录，这类记录越多叶子越长。新来的人是一棵刚冒头的小树。</p>',
      '<p>The studio is called Palm Tree, so each person is a palm. The trunk grows one ring a month, thicker in a busy month; the crown has six fronds, one per kind of record, longer the more records of that kind. A newcomer is a sapling just breaking ground.</p>');
    if (su) h += `<h4>${su.name} · ${su.roleName}</h4>` + fact(t('到这一天的记录', 'Records to this day'), fmt(mine[si])) + FAMILY.map((f, j) => [f.name, D.recs.filter((r) => r[0] <= day && c.seenBy(r, si) && c.famOfKind[r[1]] === j).length]).filter((x) => x[1]).map(([n, v]) => fact(n, fmt(v))).join('');
    else h += `<h4>${t('到这一天', 'Up to this day')}</h4>` + users.map((u, k) => [u, mine[k]]).sort((a, b) => b[1] - a[1]).map(([u, v]) => fact(u.name, u.join > day ? t('未入职', 'Not yet joined') : fmt(v))).join('');
    return h + c.legend() + t('<p class="hint">树的高度是有记录的月数，不是记录总数；数量看树干粗细和叶子长短。</p>', '<p class="hint">A tree’s height is the number of months with records, not the total; for amounts, look at trunk thickness and frond length.</p>'); },
};
