import { paperGrain } from '../materials.js';
// B3 · Ridgelines. Paper landscape in daylight: each person is a ridge, cut from layered card, one layer per kind of
// record. Height is how much reached them that week. Each person walks along their own ridge to today's date.
import { t } from './lang.js';
let c, rows = {}, order;
const WEEKS = 57, X0 = -13, DX = 26 / (WEEKS - 1), GAPZ = 2.5, SCALE = .085;
export default {
  name: t('山脊线', 'Ridgelines'), idea: t('纸雕山脊 · 日光 · 人随时间行走', 'Paper ridges · daylight · people walk with time'), theme: 'light', camera: { t: [-3, 1.5, 0], r: 37, th: -.38, ph: 1.02 }, still: true,
  build(ctx, g) { c = ctx; const { THREE, D, users, FAMILY, famOfKind } = c;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.MeshStandardMaterial({ color: 0xE9E4D8, roughness: .95 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; g.add(floor);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(29, .3, users.length * GAPZ + 2), new THREE.MeshStandardMaterial({ map: paperGrain(), color: 0xfffefa, roughness: .9 })); slab.position.y = .15; slab.castShadow = slab.receiveShadow = true; g.add(slab);
    order = [...users].sort((a, b) => D.totals[a.id] - D.totals[b.id]);               // quietest in front, busiest at the back
    order.forEach((u, i) => { const k = c.uidx[u.id], z = (users.length - 1) / 2 * GAPZ - i * GAPZ;
      const week = FAMILY.map(() => new Float32Array(WEEKS));
      D.recs.forEach((r) => { if (c.seenBy(r, k)) week[famOfKind[r[1]]][Math.min(WEEKS - 1, Math.floor(r[0] / 7))]++; });
      const smooth = week.map((w) => w.map((_, j) => (.25 * (w[j - 1] ?? w[j]) + .5 * w[j] + .25 * (w[j + 1] ?? w[j]))));
      const top = new Float32Array(WEEKS), layers = [];
      FAMILY.forEach((f, fi) => { const pos = [], idx = [];
        for (let j = 0; j < WEEKS; j++) { const x = X0 + j * DX, y0 = .3 + top[j] * SCALE, y1 = y0 + smooth[fi][j] * SCALE; top[j] += smooth[fi][j];
          for (const dz of [.16, -.16]) pos.push(x, y0, z + dz, x, y1, z + dz); }
        for (let j = 0; j < WEEKS - 1; j++) { const a = j * 4, b = a + 4; idx.push(a, b, a + 1, a + 1, b, b + 1, a + 2, a + 3, b + 2, a + 3, b + 3, b + 2, a + 1, b + 1, a + 3, a + 3, b + 1, b + 3); }
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
        const paper = new THREE.Color(f.color).lerp(new THREE.Color(0xfffefa), .25);
        const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: paper, roughness: .9, side: THREE.DoubleSide, transparent: true })); mesh.castShadow = true; g.add(mesh); layers.push(mesh); });
      const ch = c.person(g, u, { x: 0, z: z + .62, face: Math.PI / 2, scale: .8 });
      rows[u.id] = { layers, top, ch, z, lb: c.label(new THREE.Vector3(X0 - 1.2, .5, z), 'plain') }; rows[u.id].lb.el.style.transform = 'translate(-100%,0)'; });
    D.months.forEach((mo, m) => { if (m % 2 === 1) c.label(new THREE.Vector3(X0 + c.dayOf(mo + '-01') / 7 * DX, .2, users.length / 2 * GAPZ + 1.4), 'plain').set(mo.replace('-', '.')); });
  },
  update(s) { const { users, fmt } = c, { day, sel, mine } = s, w = Math.min(WEEKS - 1, day / 7);
    users.forEach((u, i) => { const p = rows[u.id], here = u.join <= day, on = sel === u.id, dim = sel && !on;
      p.layers.forEach((m) => { m.geometry.setDrawRange(0, Math.max(0, Math.floor(w)) * 18); m.material.opacity = dim ? .18 : 1; m.castShadow = !dim; });
      p.ch.group.visible = here; p.ch.group.position.x = X0 + w * DX; p.ch.group.position.y = .3; c.setRing(p.ch, on);
      p.lb.set(`${u.name}<small>${here ? fmt(mine[i]) : t(u.joined + ' 入职', `joins ${u.joined}`)}</small>`, on ? 'on' : dim ? 'dim' : ''); });
  },
  panel(s) { const { users, fmt, fact } = c, { su, si, mine, day } = s;
    let h = t('<p>一张纸雕的地形：每个人是一道山脊，按记录类型分层叠起，高度是这一周到达这个人的记录数。人沿着自己的山脊走到今天；山越高，那段时间越忙。</p>',
      '<p>A cut-paper landscape: each person is a ridge, layered by kind of record, and its height is the number of records that reached them that week. People walk along their own ridge to today; the higher the ridge, the busier that time.</p>');
    if (su) { const top = rows[su.id].top; let best = 0; top.forEach((v, j) => { if (j <= day / 7 && v > top[best]) best = j; });
      h += `<h4>${su.name} · ${su.roleName}</h4>` + fact(t('到这一天的记录', 'Records to this day'), fmt(mine[si])) + fact(t('最忙的一周', 'Busiest week'), t(c.dateOf(best * 7) + ' 起', `from ${c.dateOf(best * 7)}`)) + fact(t('入职日期', 'Joined'), su.joined); }
    else h += `<h4>${t('到这一天', 'Up to this day')}</h4>` + users.map((u, k) => [u, mine[k]]).sort((a, b) => b[1] - a[1]).map(([u, v]) => fact(u.name, u.join > day ? t('未入职', 'Not yet joined') : fmt(v))).join('');
    return h + c.legend() + t('<p class="hint">按周统计并做了平滑，所以山脊是连续的曲线。</p>', '<p class="hint">Counted by week and smoothed, so each ridge is a continuous curve.</p>'); },
};
