// B5 · Year dials. Each person stands at the centre of their own dial: fifty-seven weeks run clockwise, and each week
// is a spoke of light, stacked by kind of record. A year of work reads like the face of a clock.
import { t } from './lang.js';
let c, dials = {};
const WEEKS = 57, R0 = 1.15, UNIT = .065, PITCH = 8.6;
export default {
  name: t('年轮钟面', 'Year dials'), idea: t('放射光辐 · 一周一根 · 顺时针走一年', 'Spokes of light · one a week · a year clockwise'), theme: 'dark', camera: { t: [0, 0, 2.2], r: 54, th: 0, ph: .52 }, still: true,
  build(ctx, g) { c = ctx; const { THREE, D, users, FAMILY, famOfKind } = c;
    [...users].sort((a, b) => D.totals[b.id] - D.totals[a.id]).forEach((u, i) => { const k = c.uidx[u.id], x = (i % 3 - 1) * PITCH * 1.25, z = (Math.floor(i / 3) - 1) * PITCH;
      const dial = new THREE.Group(); dial.position.set(x, 0, z); g.add(dial);
      const plate = new THREE.Mesh(new THREE.CircleGeometry(4.1, 72), new THREE.MeshStandardMaterial({ color: 0x0B1020, roughness: .9 })); plate.rotation.x = -Math.PI / 2; plate.position.y = -.02; dial.add(plate);
      dial.add(c.ringMesh(R0 - .12, 0xFFD08A, .5, .012)); dial.add(c.ringMesh(4.1, 0xFFD08A, .18, .012));
      const week = Array.from({ length: WEEKS }, () => FAMILY.map(() => 0));
      D.recs.forEach((r) => { if (c.seenBy(r, k)) week[Math.min(WEEKS - 1, Math.floor(r[0] / 7))][famOfKind[r[1]]]++; });
      const spokes = week.map((fam, w) => { const a = -Math.PI / 2 + w / WEEKS * Math.PI * 2, pivot = new THREE.Group(); pivot.rotation.y = -a; dial.add(pivot); let r = R0; const parts = [];
        fam.forEach((n, fi) => { if (!n) return; const len = n * UNIT, m = new THREE.Mesh(new THREE.BoxGeometry(len, .1 + n * .012, .2), new THREE.MeshStandardMaterial({ color: new THREE.Color(FAMILY[fi].color).multiplyScalar(.25), emissive: FAMILY[fi].color, emissiveIntensity: .7, roughness: 1, transparent: true }));
          m.position.set(r + len / 2, .05 + n * .006, 0); r += len + .015; pivot.add(m); parts.push(m); });
        return parts; });
      const hand = new THREE.Group(); const needle = new THREE.Mesh(new THREE.BoxGeometry(4.1 - R0, .02, .03), new THREE.MeshBasicMaterial({ color: 0xFFD08A })); needle.position.x = (4.1 + R0) / 2; hand.add(needle); dial.add(hand);
      const ch = c.person(dial, u, { scale: 1.1 });
      dials[u.id] = { dial, spokes, hand, ch, lb: c.label(new THREE.Vector3(x, 0, z + 4.5)) }; });
  },
  update(s) { const { users, fmt } = c, { day, sel, mine } = s, w = Math.min(WEEKS - 1, Math.floor(day / 7));
    users.forEach((u, i) => { const d = dials[u.id], here = u.join <= day, on = sel === u.id, dim = sel && !on;
      d.spokes.forEach((parts, k) => parts.forEach((m) => { m.visible = k <= w; m.material.opacity = dim ? .12 : 1; m.material.emissiveIntensity = dim ? .08 : .7; }));
      d.hand.rotation.y = Math.PI / 2 - day / 7 / WEEKS * Math.PI * 2; d.ch.group.visible = here; d.ch.group.rotation.y = d.hand.rotation.y + Math.PI / 2; c.setRing(d.ch, on);
      d.lb.set(`${u.name}<small>${here ? fmt(mine[i]) : t(u.joined + ' 入职', `joins ${u.joined}`)}</small>`, on ? 'on' : dim ? 'dim' : ''); });
  },
  panel(s) { const { users, fmt, fact } = c, { su, si, mine, day } = s;
    let h = t('<p>每个人站在自己的钟面中央：五十七周顺时针排成一圈，从十二点方向的 2025 年 9 月开始；每周是一根光辐，按记录类型由内向外叠加，越长越忙。金色指针指向今天，人也朝着今天。</p>',
      '<p>Each person stands at the centre of their own dial: fifty-seven weeks run clockwise, starting with September 2025 at twelve o’clock. Each week is a spoke of light, stacked outward by kind of record; the longer, the busier. The gold hand points to today, and so does the person.</p>');
    if (su) h += `<h4>${su.name} · ${su.roleName}</h4>` + fact(t('到这一天的记录', 'Records to this day'), fmt(mine[si])) + fact(t('入职日期', 'Joined'), su.joined);
    else h += `<h4>${t('到这一天', 'Up to this day')}</h4>` + users.map((u, k) => [u, mine[k]]).sort((a, b) => b[1] - a[1]).map(([u, v]) => fact(u.name, u.join > day ? t('未入职', 'Not yet joined') : fmt(v))).join('');
    return h + c.legend() + t('<p class="hint">九个钟面用同一个比例，可以直接比较长短。</p>', '<p class="hint">All nine dials share one scale, so lengths can be compared directly.</p>'); },
};
