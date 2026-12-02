import { instrumentBase } from '../materials.js';
// B2 · Memory spirals. Each person stands inside their own spiral of light: one turn is one month, one bead is one
// record, and each kind of record keeps to its own strand. A person who joined late has a short spiral near the top.
import { t } from './lang.js';
let c, cols = {};
const TURNS = 13, HEIGHT = 8.2, GAP = 4.3;
export default {
  name: t('记忆螺旋', 'Memory spirals'), idea: t('光的螺旋 · 一圈一个月 · 每人一座', 'Spirals of light · one turn a month · one per person'), theme: 'dark', camera: { t: [0, 4.2, 0], r: 36, th: .0, ph: 1.3 },
  build(ctx, g) { c = ctx; const { THREE, D, users, FAMILY, famOfKind } = c;
    c.floorDisc(g, 21);
    [...users].sort((a, b) => D.totals[b.id] - D.totals[a.id]).forEach((u, i) => { const k = c.uidx[u.id], a = (i - 4) * .15, x = Math.sin(a) * 20 * 1.02, z = -Math.cos(a) * 20 + 16;
      const col = new THREE.Group(); col.position.set(x, .08, z); g.add(col);
      instrumentBase(col, 1.80, 0x1c3343, 0x87cce3);
      const recs = D.recs.filter((r) => c.seenBy(r, k)), pos = new Float32Array(recs.length * 3), colr = new Float32Array(recs.length * 3), tint = new THREE.Color();
      recs.forEach((r, j) => { const t = r[0] / c.LAST, f = famOfKind[r[1]], ang = t * TURNS * Math.PI * 2, rad = .62 + f * .17 + (Math.random() - .5) * .05;
        pos.set([Math.cos(ang) * rad, .5 + t * HEIGHT + (Math.random() - .5) * .04, Math.sin(ang) * rad], j * 3); tint.setHex(FAMILY[f].color); colr.set([tint.r, tint.g, tint.b], j * 3); });
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(colr, 3));
      const beads = new THREE.Points(geo, new THREE.PointsMaterial({ size: .3, map: c.dotTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); col.add(beads);
      const guide = []; for (let s = 0; s <= TURNS * 48; s++) { const t = s / (TURNS * 48), ang = t * TURNS * Math.PI * 2; guide.push(new THREE.Vector3(Math.cos(ang) * 1.62, .5 + t * HEIGHT, Math.sin(ang) * 1.62)); }
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(guide), c.lineMat(0xFFD08A, .3)); col.add(line);
      const now = c.ringMesh(1.7, 0xFFD08A, .9, .018); col.add(now);
      const ch = c.person(col, u, {}); ch.group.rotation.y = -a;
      cols[u.id] = { col, beads, line, now, ch, days: recs.map((r) => r[0]), lb: c.label(new THREE.Vector3(x, -.15, z + 1.9)) }; });
  },
  tick(dt) { for (const id in cols) { cols[id].beads.rotation.y += dt * .12; cols[id].line.rotation.y += dt * .12; } },
  update(s) { const { users, fmt } = c, { day, sel, mine } = s;
    users.forEach((u, i) => { const p = cols[u.id], here = u.join <= day, on = sel === u.id, dim = sel && !on;
      let n = 0; while (n < p.days.length && p.days[n] <= day) n++; p.beads.geometry.setDrawRange(0, n);
      p.beads.material.opacity = dim ? .22 : 1; p.line.material.opacity = dim ? .05 : on ? .5 : .22; p.line.geometry.setDrawRange(0, Math.max(2, Math.round(day / c.LAST * TURNS * 48)));
      p.now.position.y = .5 + day / c.LAST * HEIGHT; p.now.material.opacity = dim ? .15 : .9; p.ch.group.visible = here; c.setRing(p.ch, on);
      p.lb.set(`${u.name.split(' ')[0]}<small>${here ? fmt(mine[i]) : t(u.joined.slice(5) + ' 入职', `joins ${u.joined.slice(5)}`)}</small>`, on ? 'on' : dim ? 'dim' : ''); });
  },
  panel(s) { const { D, users, FAMILY, fmt, fact } = c, { su, si, mine, day } = s;
    let h = t('<p>每个人站在自己的光之螺旋里：一圈是一个月，一颗光珠是一条记录，同一类记录走同一股。螺旋越密，这段时间的往来越多；入职晚的人，螺旋从高处才开始。</p>',
      '<p>Each person stands inside their own spiral of light: one turn is a month, one bead is a record, and each kind of record keeps to its own strand. The denser the spiral, the busier that stretch; for people who joined late, the spiral starts high up.</p>');
    if (su) { const fam = FAMILY.map((f, j) => [f.name, D.recs.filter((r) => r[0] <= day && c.seenBy(r, si) && c.famOfKind[r[1]] === j).length]);
      h += `<h4>${su.name} · ${su.roleName}</h4>` + fact(t('到这一天的记录', 'Records to this day'), fmt(mine[si])) + fam.filter((x) => x[1]).map(([n, v]) => fact(n, fmt(v))).join(''); }
    else h += `<h4>${t('到这一天', 'Up to this day')}</h4>` + users.map((u, k) => [u, mine[k]]).sort((a, b) => b[1] - a[1]).map(([u, v]) => fact(u.name, u.join > day ? t('未入职', 'Not yet joined') : fmt(v))).join('');
    return h + c.legend() + t('<p class="hint">由内到外六股：聊天、邮件、会议、文件、任务、个人记录。</p>', '<p class="hint">Six strands from the inside out: chats, email, meetings, files, tasks, work notes.</p>'); },
};
