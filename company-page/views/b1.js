// B1 · Strata. A section model: people across, months in depth, stacked layers by kind of record.
import { t } from './lang.js';
let c, cols = [], people = {};
const LANE = 2.3, STEP = 1.2, H = .022;
export default {
  name: t('记忆地层', 'Memory strata'), idea: t('剖面模型 · 层叠 · 生长', 'Section model · layers · growth'), theme: 'dark', camera: { t: [0, 1.4, 1], r: 33, th: -.55, ph: .98 },
  build(ctx, g) { c = ctx; const { THREE, D, users, FAMILY } = c, n = D.months.length, w = users.length * LANE, d = n * STEP;
    const base = new THREE.Mesh(new THREE.BoxGeometry(w + 1.6, .12, d + 4.4), new THREE.MeshStandardMaterial({ color: 0x0B1020, roughness: .95 })); base.position.set(0, -.09, .9); g.add(base);
    const grid = [];
    for (let i = 0; i <= users.length; i++) { const x = (i - users.length / 2) * LANE; grid.push(x, 0, -d / 2, x, 0, d / 2); }
    for (let m = 0; m <= n; m++) { const z = (m - n / 2) * STEP; grid.push(-w / 2, 0, z, w / 2, 0, z); }
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(grid, 3)); g.add(new THREE.LineSegments(gg, c.lineMat(0xFFD08A, .13)));
    [...users].sort((a, b) => D.totals[b.id] - D.totals[a.id]).forEach((u, i) => { const x = (i - (users.length - 1) / 2) * LANE;
      D.months.forEach((mo, m) => { const z = (m - (n - 1) / 2) * STEP; let y = 0; const parts = [];
        FAMILY.forEach((f) => { const cnt = f.kinds.reduce((a, k) => a + (D.seen[u.id][mo][k] || 0), 0); if (!cnt) return; const h = cnt * H;
          const mesh = new THREE.Mesh(new THREE.BoxGeometry(LANE * .62, h, STEP * .72), new THREE.MeshStandardMaterial({ color: new THREE.Color(f.color).multiplyScalar(.22), emissive: f.color, emissiveIntensity: .62, roughness: 1, transparent: true }));
          mesh.position.set(x, y + h / 2, z); mesh.userData.y = y + h / 2; y += h + .012; g.add(mesh); parts.push(mesh); });
        cols.push({ u: u.id, m, parts }); });
      const z = n / 2 * STEP + 1.3; people[u.id] = { ...c.person(g, u, { x, z }), lb: c.label(new THREE.Vector3(x, 1.55, z)) }; });
    D.months.forEach((mo, m) => { if (m % 2 === 0) c.label(new THREE.Vector3(-w / 2 - 1.1, .1, (m - (n - 1) / 2) * STEP), 'plain').set(mo.replace('-', '.')); });
  },
  update(s) { const { users, fmt } = c, { sel, day, mine, month, monthPart } = s;
    cols.forEach((cl) => cl.parts.forEach((m) => { const part = cl.m === month ? Math.max(.05, monthPart) : 1; m.visible = cl.m <= month; m.scale.y = part; m.position.y = m.userData.y * part;
      const on = !sel || sel === cl.u; m.material.opacity = on ? .95 : .12; m.material.emissiveIntensity = on ? .62 : .05; }));
    users.forEach((u, i) => { const p = people[u.id], here = u.join <= day; p.group.visible = here; c.setRing(p, sel === u.id);
      p.lb.set(`${u.name.split(' ')[0]}<small>${here ? fmt(mine[i]) : t(u.joined.slice(5) + ' 入职', `joins ${u.joined.slice(5)}`)}</small>`, sel === u.id ? 'on' : sel ? 'dim' : ''); });
  },
  panel(s) { const { users, fmt, fact } = c, { su, si, mine, day } = s;
    return t('<p>像一张剖面模型：横向是九个人，纵深是月份，高度是这个月进入这个人记忆的记录数，颜色是记录类型。拖动时间，地层逐月长高。</p>',
      '<p>A section model: the nine people run across, the months run front to back, height is the number of records that entered that person’s memory that month, and colour is the kind of record. Drag the time bar and the strata grow month by month.</p>') +
      (su ? `<h4>${su.name} · ${su.roleName}</h4>` + fact(t('到这一天的记录', 'Records to this day'), fmt(mine[si])) + fact(t('入职日期', 'Joined'), su.joined)
        : `<h4>${t('到这一天', 'Up to this day')}</h4>` + users.map((u, k) => [u, mine[k]]).sort((a, b) => b[1] - a[1]).map(([u, v]) => fact(u.name, u.join > day ? t('未入职', 'Not yet joined') : fmt(v))).join('')) +
      c.legend() + t('<p class="hint">每个人的记录按“首次看到”的月份计入，所以 Noah 的地层从 2026 年 8 月才开始。</p>', '<p class="hint">Each record counts in the month a person first saw it, so Noah’s strata only begin in August 2026.</p>'); },
};
