import { luminousDisc } from '../materials.js';
// A2 · Record galaxy. The archive as a slowly turning spiral: the centre is the first day, the rim is today,
// each arm is a project. People stand on the rim; choosing one leaves only their stars alight.
import { t, pl } from './lang.js';
let c, disc, points, people = {}, rim, base = [];
const R0 = 1.2, R1 = 10.5, ORBIT = 13;
const radius = (d) => R0 + (R1 - R0) * Math.sqrt(d / 394);
export default {
  name: t('档案星系', 'Record galaxy'), idea: t('旋臂 · 由内向外生长 · 缓慢转动', 'Spiral arms · growing outward · slowly turning'), theme: 'dark', camera: { t: [0, .4, 0], r: 38, th: .5, ph: 1.02 },
  build(ctx, g) { c = ctx; const { THREE, D, users } = c;
    disc = new THREE.Group(); g.add(disc);
    const n = D.recs.length, pos = new Float32Array(n * 3), arms = D.projects.length + 1;
    D.recs.forEach(([d, , p], i) => { const r = radius(d) + (Math.random() - .5) * .25, a = (p + 1) / arms * Math.PI * 2 + r * .42 + (Math.random() - .5) * .3;
      pos.set([Math.cos(a) * r, (Math.random() - .5) * (.9 - r * .05), Math.sin(a) * r], i * 3); });
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    points = new THREE.Points(geo, new THREE.PointsMaterial({ size: .38, map: c.dotTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); disc.add(points);
    const light = luminousDisc(5,[[0,'#ffdf9f'],[.06,'#ffca7a'],[.20,'#693e63'],[.45,'#2e3460'],[1,'rgba(0,0,0,0)']]);
    light.position.y = -.15; disc.add(light);
    // soft dust and a bright heart
    const m = 2600, dust = new Float32Array(m * 3);
    for (let i = 0; i < m; i++) { const r = R0 + Math.random() ** .7 * (R1 - R0 + 1.5), a = Math.floor(Math.random() * arms) / arms * Math.PI * 2 + r * .42 + (Math.random() - .5) * .9; dust.set([Math.cos(a) * r, (Math.random() - .5) * .5, Math.sin(a) * r], i * 3); }
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dust, 3));
    disc.add(new THREE.Points(dg, new THREE.PointsMaterial({ size: .5, map: c.dotTexture(), color: 0x5c6cff, transparent: true, opacity: .1, depthWrite: false, blending: THREE.AdditiveBlending })));
    for (const [s, o] of [[5, .5], [2.2, .9]]) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: c.dotTexture(), color: 0xFFD08A, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending })); sp.scale.setScalar(s); disc.add(sp); }
    rim = c.ringMesh(1, 0xFFD08A, .7, .0016); g.add(rim);
    g.add(c.ringMesh(ORBIT, 0xFFD08A, .16, .012));
    users.forEach((u, i) => { const a = Math.PI / 2 + (i - 4) * (Math.PI * 2 / 9), x = Math.cos(a) * ORBIT, z = Math.sin(a) * ORBIT;
      const ch = c.person(g, u, { x, z, face: Math.atan2(-x, -z) });
      const pad = new c.THREE.Mesh(new THREE.CylinderGeometry(.75, .6, .12, 40), new THREE.MeshStandardMaterial({ color: 0x141a2e, roughness: .6, metalness: .4 })); pad.position.set(x, -.08, z); g.add(pad);
      const beam = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x * .95, .05, z * .95), new THREE.Vector3(x * .1, .05, z * .1)]), c.lineMat(0xFFD08A, .2)); g.add(beam);
      const arc = new THREE.Line(new THREE.BufferGeometry(), c.lineMat(0x4FE3CF, .5)); g.add(arc);
      people[u.id] = { ...ch, pad, beam, arc, a, lb: c.label(new THREE.Vector3(x, 1.6, z)) }; });
    c.label(new THREE.Vector3(0, 2.2, 0), 'title').set(t('公司档案 · 中心是第一天，边缘是今天', 'Company archive · the centre is day one, the rim is today'));
  },
  tick(dt) { disc.rotation.y += dt * .03; },
  update(s) { const { THREE, D, users, FAMILY, famOfKind, fmt } = c, { day, sel, si, mine, shared } = s;
    const col = points.geometry.attributes.color, k = new THREE.Color();
    D.recs.forEach((r, i) => { if (r[0] > day) k.setRGB(0, 0, 0); else { k.setHex(FAMILY[famOfKind[r[1]]].color); k.multiplyScalar(si < 0 ? 1 : c.seenBy(r, si) ? 1.35 : .05); } col.setXYZ(i, k.r, k.g, k.b); });
    col.needsUpdate = true; rim.scale.setScalar(radius(day) + .3);
    users.forEach((u, i) => { const p = people[u.id], here = u.join <= day, on = sel === u.id; p.group.visible = here; p.beam.visible = here; c.setRing(p, on);
      p.pad.material.emissive.setHex(on ? 0xFFD08A : 0); p.pad.material.emissiveIntensity = .5; p.beam.material.opacity = on ? .9 : sel ? .05 : .08 + .4 * mine[i] / Math.max(...mine, 1);
      p.lb.set(here ? `${u.name}<small>${on || !sel ? t(fmt(mine[i]) + ' 条', `${fmt(mine[i])} ${pl(mine[i], 'record')}`) : t('共同 ' + fmt(shared[i]), `${fmt(shared[i])} shared`)}</small>` : `${u.name}<small>${t(`${u.joined} 入职`, `joins ${u.joined}`)}</small>`, on ? 'on' : sel && !shared[i] ? 'dim' : '');
      const linked = sel && !on && here && shared[i] > 0; p.arc.visible = !!linked;
      if (linked) { const a0 = people[sel].a; let da = p.a - a0; da = Math.atan2(Math.sin(da), Math.cos(da)); const pts = [];
        for (let t = 0; t <= 40; t++) { const a = a0 + da * t / 40, r = ORBIT - 1 - Math.sin(t / 40 * Math.PI) * Math.abs(da) * 1.2; pts.push(new THREE.Vector3(Math.cos(a) * r, .08, Math.sin(a) * r)); }
        p.arc.geometry.setFromPoints(pts); p.arc.material.opacity = .15 + .75 * shared[i] / Math.max(...shared, 1); } });
  },
  panel(s) { const { D, users, fmt, fact } = c, { su, si, mine, shared, stored } = s;
    let h = t('<p>公司档案是一个缓慢转动的星系：每颗星是一条记录，从中心向外按时间生长，每条旋臂是一个项目。九个人站在外圈，各自只看到属于自己的星。</p>',
      '<p>The company archive as a slowly turning galaxy: each star is one record, growing outward from the centre over time, and each arm is one project. The nine people stand on the rim, and each sees only their own stars.</p>');
    if (su) h += `<h4>${su.name} · ${su.roleName}</h4>` + fact(t('能看到的记录', 'Records they can see'), fmt(mine[si]) + ' / ' + fmt(stored)) + fact(t('入职日期', 'Joined'), su.joined) +
      `<h4>${t('和谁共同看到的记录最多', 'Shares the most records with')}</h4>` + users.map((u, k) => [u, shared[k]]).filter(([u, v]) => u.id !== su.id && v).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([u, v]) => fact(u.name, fmt(v))).join('');
    else h += `<h4>${t('到这一天', 'Up to this day')}</h4>` + fact(t('记录总数', 'Total records'), fmt(stored)) + fact(t('项目（旋臂）', 'Projects (arms)'), D.projects.length) + fact(t('在职人数', 'People on staff'), users.filter((u) => u.join <= s.day).length) +
      t('<p class="hint">拖动时间，星系从中心向外长大。点一个人，只留下这个人的星。</p>', '<p class="hint">Drag the time bar and the galaxy grows outward. Click a person to keep only their stars.</p>');
    return h + c.legend(); },
};
