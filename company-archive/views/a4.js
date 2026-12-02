// A4 · Glass archive. Thirteen sheets of frosted glass float at dusk, one per month, the newest on top. Every record
// is a dot of colour set in its month's sheet, in the column of its project. A chosen person lights only their dots.
import { t, pl } from './lang.js';
let c, sheets = [], points, people = {};
const W = 11, DEPTH = 5.6, STEP = .62, Y0 = 1.1;
export default {
  name: t('玻璃档案馆', 'Glass archive'), idea: t('磨砂玻璃 · 黄昏渐变 · 一月一片', 'Frosted glass · dusk · one sheet a month'), theme: 'dusk', camera: { t: [0, 4.6, 0], r: 34, th: .55, ph: 1.2 },
  build(ctx, g) { c = ctx; const { THREE, D, users } = c, cols = D.projects.length + 1;
    const month = (d) => D.months.indexOf(c.dateOf(d).slice(0, 7));
    D.months.forEach((mo, m) => { const y = Y0 + m * STEP, geo = new THREE.BoxGeometry(W, .04, DEPTH);
      const glass = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color: 0x91d7ee, transparent: true, opacity: .12, roughness: .16, metalness: .18, clearcoat: .9, iridescence: .45, depthWrite: false })); glass.position.y = y;
      const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geo), c.lineMat(0xffffff, .35)); edge.position.y = y; g.add(glass, edge); sheets.push({ glass, edge, m });
      if (m % 3 === 0 || m === 12) c.label(new THREE.Vector3(-W / 2 - .9, y, DEPTH / 2), 'plain').set(mo.replace('-', '.')); });
    const n = D.recs.length, pos = new Float32Array(n * 3);
    D.recs.forEach((r, i) => { const m = Math.max(0, month(r[0])), dim = new Date(Date.UTC(2025, 8 + m + 1, 0)).getUTCDate(), dom = +c.dateOf(r[0]).slice(8);
      pos.set([(r[2] + 1 + .15 + Math.random() * .7) / cols * W - W / 2, Y0 + m * STEP + .05, ((dom - .5 + (Math.random() - .5) * .8) / dim - .5) * DEPTH * .92], i * 3); });
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 4), 4));
    points = new THREE.Points(geo, new THREE.PointsMaterial({ size: .2, map: c.dotTexture(), vertexColors: true, transparent: true, depthWrite: false })); g.add(points);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(15, 96), new THREE.MeshStandardMaterial({ color: 0x1a1236, roughness: .35, metalness: .6, transparent: true, opacity: .75 })); floor.rotation.x = -Math.PI / 2; g.add(floor);
    users.forEach((u, i) => { const a = Math.PI / 2 + (i - 4) * .36, x = Math.cos(a) * 10.5, z = Math.sin(a) * 9.5 - 1;
      people[u.id] = { ...c.person(g, u, { x, z, face: Math.atan2(-x, -z) }), lb: c.label(new THREE.Vector3(x, 1.6, z)) }; });
    c.label(new THREE.Vector3(0, Y0 + 13 * STEP + .5, 0), 'title').set(t('一片玻璃是一个月 · 一列是一个项目', 'One sheet per month · one column per project'));
  },
  update(s) { const { THREE, D, users, FAMILY, famOfKind, fmt } = c, { day, sel, si, mine, shared, month } = s;
    const col = points.geometry.attributes.color, k = new THREE.Color();
    D.recs.forEach((r, i) => { const on = r[0] <= day, own = si < 0 || c.seenBy(r, si); k.setHex(FAMILY[famOfKind[r[1]]].color); col.setXYZW(i, k.r, k.g, k.b, !on ? 0 : own ? 1 : .07); });
    col.needsUpdate = true;
    sheets.forEach((sh) => { const on = sh.m <= month; sh.glass.material.opacity = on ? (sh.m === month ? .28 : .14) : .015; sh.edge.material.opacity = on ? (sh.m === month ? .9 : .35) : .06; sh.edge.material.color.setHex(sh.m === month ? 0xFFD08A : 0xffffff); });
    users.forEach((u, i) => { const p = people[u.id], here = u.join <= day, on = sel === u.id; p.group.visible = here; c.setRing(p, on);
      p.lb.set(here ? `${u.name}<small>${on || !sel ? t(fmt(mine[i]) + ' 条', `${fmt(mine[i])} ${pl(mine[i], 'record')}`) : t('共同 ' + fmt(shared[i]), `${fmt(shared[i])} shared`)}</small>` : `${u.name}<small>${t(`${u.joined} 入职`, `joins ${u.joined}`)}</small>`, on ? 'on' : sel && !shared[i] ? 'dim' : ''); });
  },
  panel(s) { const { D, fmt, fact } = c, { su, si, mine, stored, day } = s;
    let h = t('<p>十三片磨砂玻璃悬在黄昏里，一片是一个月，最新的在最上面。每条记录是嵌在当月玻璃里的一个色点，横向按项目分列，纵深是这个月的第几天。</p>',
      '<p>Thirteen sheets of frosted glass float at dusk, one per month, the newest on top. Each record is a dot of colour set in its month’s sheet: across by project, front to back by day of the month.</p>');
    if (su) { const per = D.months.map((mo) => [mo, D.recs.filter((r) => r[0] <= day && c.seenBy(r, si) && c.dateOf(r[0]).startsWith(mo)).length]).sort((a, b) => b[1] - a[1]);
      h += `<h4>${su.name} · ${su.roleName}</h4>` + fact(t('能看到的记录', 'Records they can see'), fmt(mine[si]) + ' / ' + fmt(stored)) + `<h4>${t('记录最多的月份', 'Busiest months')}</h4>` + per.slice(0, 4).map(([mo, v]) => fact(mo, fmt(v))).join(''); }
    else h += `<h4>${t('到这一天', 'Up to this day')}</h4>` + fact(t('记录总数', 'Total records'), fmt(stored)) + fact(t('玻璃片（月）', 'Sheets (months)'), D.months.length) + fact(t('列（项目）', 'Columns (projects)'), D.projects.length) +
      t('<p class="hint">金边的那一片是当前月份。点一个人，只有他的色点还亮着。</p>', '<p class="hint">The sheet with the gold edge is the current month. Click a person and only their dots stay lit.</p>');
    return h + c.legend(); },
};
