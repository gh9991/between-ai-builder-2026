// A1 · Shared record core. A column of light in a dark room: one point per record, height = time, angle = project.
import { t, pl } from './lang.js';
let c, desks = {}, points, dateRing;
const CORE_R = 2.2, CORE_H = 7.6, DESK_R = 8.2;
export default {
  name: t('共享档案核心', 'Shared record core'), idea: t('光柱 · 夜空 · 围坐', 'Column of light · night sky · a seated circle'), theme: 'dark', camera: { t: [0, 2.9, 0], r: 31, th: .35, ph: 1.0 },
  build(ctx, g) { c = ctx; const { THREE, D, users } = c;
    c.floorDisc(g, 11.2);
    const n = D.recs.length, pos = new Float32Array(n * 3), sector = (Math.PI * 2) / (D.projects.length + 1);
    D.recs.forEach(([d, , p], i) => { const a = (p + 1) * sector + (Math.random() - .5) * sector * .78, r = CORE_R + (Math.random() - .5) * .5;
      pos.set([Math.cos(a) * r, .6 + d / c.LAST * CORE_H + (Math.random() - .5) * .05, Math.sin(a) * r], i * 3); });
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    points = new THREE.Points(geo, new THREE.PointsMaterial({ size: .27, map: c.dotTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); g.add(points);
    for (let m = 0; m <= 13; m++) { const r = c.ringMesh(CORE_R + .55, 0xFFD08A, m % 13 ? .07 : .4, .012); r.position.y = .6 + m / 13 * CORE_H; g.add(r); }
    const glow = new THREE.Mesh(new THREE.CylinderGeometry(.5, .5, CORE_H, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xFFD08A, transparent: true, opacity: .05, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.position.y = .6 + CORE_H / 2; g.add(glow);
    dateRing = c.ringMesh(CORE_R + .75, 0xFFD08A, .9, .03); g.add(dateRing);
    c.label(new THREE.Vector3(0, CORE_H + 1.9, 0), 'title').set(t('公司档案 · 每条记录只存一份', 'Company archive · every record stored once'));
    users.forEach((u, i) => { const a = -Math.PI / 2 + (i - 4) * (Math.PI * 2 / 9), x = Math.cos(a) * DESK_R, z = Math.sin(a) * DESK_R;
      const ch = c.person(g, u, { seated: true, x, z, face: Math.atan2(-x, -z) });
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(x * .86, 1.1, z * .86), new THREE.Vector3(x * .5, 4.2, z * .5), new THREE.Vector3(x * .27, 2.6 + i % 3 * 1.4, z * .27));
      const beam = new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(40)), c.lineMat(0xFFD08A, .3)); g.add(beam);
      const ghost = c.ringMesh(.7, 0xFFD08A, .5, .015); ghost.position.set(x, .02, z); g.add(ghost);
      const link = new THREE.Line(new THREE.BufferGeometry(), c.lineMat(0x4FE3CF, .5)); g.add(link);
      desks[u.id] = { ...ch, beam, ghost, link, x, z, lb: c.label(new THREE.Vector3(x, 2.05, z)) }; });
  },
  update(s) { const { THREE, D, users, FAMILY, famOfKind, fmt } = c, { day, sel, si, mine, shared } = s;
    const col = points.geometry.attributes.color, k = new THREE.Color();
    D.recs.forEach((r, i) => { if (r[0] > day) k.setRGB(0, 0, 0); else { k.setHex(FAMILY[famOfKind[r[1]]].color); k.multiplyScalar(si < 0 ? 1 : c.seenBy(r, si) ? 1.3 : .06); } col.setXYZ(i, k.r, k.g, k.b); });
    col.needsUpdate = true; dateRing.position.y = .6 + day / c.LAST * CORE_H;
    users.forEach((u, i) => { const d = desks[u.id], here = u.join <= day, on = sel === u.id;
      d.group.visible = here; d.ghost.visible = !here; d.beam.visible = here; c.setRing(d, on);
      d.beam.material.opacity = on ? .95 : sel ? .1 : .14 + .5 * mine[i] / Math.max(...mine, 1);
      d.lb.set(here ? `${u.name}<small>${on || !sel ? t(fmt(mine[i]) + ' 条', `${fmt(mine[i])} ${pl(mine[i], 'record')}`) : t('共同 ' + fmt(shared[i]), `${fmt(shared[i])} shared`)}</small>` : `${u.name}<small>${t(`${u.joined} 入职`, `joins ${u.joined}`)}</small>`, on ? 'on' : sel && !shared[i] ? 'dim' : '');
      const linked = sel && !on && here && shared[i] > 0 && users[si].join <= day; d.link.visible = !!linked;
      if (linked) { const a = desks[sel]; d.link.geometry.setFromPoints(new THREE.QuadraticBezierCurve3(new THREE.Vector3(a.x * .8, .06, a.z * .8), new THREE.Vector3((a.x + d.x) * .3, .06, (a.z + d.z) * .3), new THREE.Vector3(d.x * .8, .06, d.z * .8)).getPoints(30));
        d.link.material.opacity = .15 + .75 * shared[i] / Math.max(...shared, 1); } });
  },
  panel(s) { const { D, users, fmt, fact } = c, { su, si, mine, shared, stored } = s; let h = t('<p>中间的光柱是公司档案：一个光点是一条记录，越高越新，同一方向是同一个项目。九个人围坐四周，各自只看到自己收到的那一部分。</p>',
      '<p>The column of light in the middle is the company archive: each point is one record, newer ones higher up, and each direction is one project. The nine people sit around it, and each sees only the part that reached them.</p>');
    if (su) { h += `<h4>${su.name} · ${su.roleName}</h4>` + fact(t('能看到的记录', 'Records they can see'), fmt(mine[si]) + ' / ' + fmt(stored)) + fact(t('入职日期', 'Joined'), su.joined) + fact(t('其中仅本人可见', 'Of which private to them'), t(fmt(D.private[su.id] || 0) + '（全期）', `${fmt(D.private[su.id] || 0)} (all time)`));
      h += `<h4>${t('和谁共同看到的记录最多', 'Shares the most records with')}</h4>` + users.map((u, k) => [u, shared[k]]).filter(([u, v]) => u.id !== su.id && v).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([u, v]) => fact(u.name, fmt(v))).join('') + t('<p class="hint">地面上的青色连线越亮，两人共同看到的记录越多。这些记录在库里只有一份。</p>', '<p class="hint">The brighter a cyan line on the floor, the more records the two share. Each of those records is stored only once.</p>'); }
    else { const multi = Object.entries(D.shared_by).filter(([k]) => +k > 1).reduce((a, [, v]) => a + v, 0), e = D.example;
      const at = e.at.slice(0, 16).replace('T', ' '), now = e.seen.filter((x) => x.at === e.at).length, later = e.seen.filter((x) => x.at !== e.at).length;
      h += `<h4>${t('全期（到 2026-09-30）', 'All time (to 2026-09-30)')}</h4>` + fact(t('记录总数', 'Total records'), fmt(D.records)) + fact(t('只有一个人看到', 'Seen by one person'), fmt(D.shared_by[1])) + fact(t('两人及以上看到', 'Seen by two or more'), fmt(multi)) +
        t(`<h4>同一条消息，看到的时间不同</h4><p>${at} 的群聊“${e.title}”：${now} 人当晚看到，${later} 人第二天 09:00 才看到。库里只存一条，每人各有一个“首次看到”的时间。</p><p class="hint">点一个人，只亮起这个人能看到的记录。</p>`,
          `<h4>One message, seen at different times</h4><p>The group chat “${e.title}” at ${at}: ${now} ${pl(now, 'person', 'people')} saw it that evening, ${later} only at 09:00 the next day. It is stored once, and each person has their own “first seen” time.</p><p class="hint">Click a person to light only the records they can see.</p>`); }
    return h + c.legend(); },
};
