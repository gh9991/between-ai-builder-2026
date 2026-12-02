import { paperGrain } from '../materials.js';
// A3 · Drawing archive. A paper model in daylight: one wall of flat-file drawers (rows = projects, columns = months).
// A drawer slides out as far as the number of records filed in it; for a chosen person only their share comes out.
import { t, pl } from './lang.js';
let c, cells = [], people = {}, marker, counts;
const CW = 1.02, CH = .46, COLS = 13, D0 = .5, PULL = .028;
export default {
  name: t('图纸库', 'Drawing archive'), idea: t('纸模型 · 日光 · 抽屉墙', 'Paper model · daylight · a wall of drawers'), theme: 'light', camera: { t: [0, 3.6, -1], r: 30, th: .42, ph: 1.12 }, still: true,
  build(ctx, g) { c = ctx; const { THREE, D, users } = c, rows = D.projects.length, W = COLS * CW, H = rows * CH;
    const paper = (color) => new THREE.MeshStandardMaterial({ map: paperGrain(), color, roughness: .92 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), paper(0xE9E4D8)); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; g.add(floor);
    const add = (w, h, d, x, y, z, color = 0xfffefa) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), paper(color)); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
    add(W + .9, H + .9, .7, 0, .5 + H / 2, -5.2 - D0 / 2 - .3, 0xf3efe4);          // the cabinet
    add(W + 1.6, .5, 2.2, 0, .25, -5, 0xe2dccd);                                    // plinth
    counts = D.projects.map(() => Array.from({ length: COLS }, () => []));           // records per drawer
    D.recs.forEach((r) => { if (r[2] < 0) return; const m = D.months.indexOf(c.dateOf(r[0]).slice(0, 7)); if (m >= 0) counts[r[2]][m].push(r); });
    D.projects.forEach((p, row) => { const y = .5 + H - (row + .5) * CH;
      for (let m = 0; m < COLS; m++) { const x = (m - (COLS - 1) / 2) * CW, box = add(CW * .93, CH * .86, 1, x, y, -5.2);
        const tag = new THREE.Mesh(new THREE.BoxGeometry(CW * .34, CH * .2, .02), paper(0xb9814f)); tag.position.set(0, 0, .51); box.add(tag);
        cells.push({ box, tag, row, m }); }
      c.label(new THREE.Vector3(-W / 2 - .5, y + .22, -5.2 + D0), 'plain').set(p.name).el.style.transform = 'translate(-100%,0)'; });
    D.months.forEach((mo, m) => { if (m % 2 === 0) c.label(new THREE.Vector3((m - (COLS - 1) / 2) * CW, H + 1.5, -5.2), 'plain').set(mo.replace('-', '.')); });
    marker = add(.04, H + .3, .04, 0, .5 + H / 2, -5.2 + D0 + .1, 0xb9814f); marker.castShadow = false;
    add(21, .1, 6.4, 0, .05, 3.2, 0xdcd5c4);                                        // rug under the desks
    users.forEach((u, i) => { const x = (i % 5 - (i < 5 ? 2 : 1.5)) * 4, z = i < 5 ? 1.4 : 4.6;
      people[u.id] = { ...c.person(g, u, { seated: true, x, z, face: Math.PI }), lb: c.label(new THREE.Vector3(x, 1.95, z)) }; });
  },
  update(s) { const { users, fmt } = c, { day, sel, si, mine, month, monthPart } = s;
    cells.forEach((cell) => { const recs = counts[cell.row][cell.m]; let all = 0, own = 0;
      for (const r of recs) if (r[0] <= day) { all++; if (si >= 0 && c.seenBy(r, si)) own++; }
      const n = si >= 0 ? own : all, depth = D0 + n * PULL; cell.box.scale.z = depth; cell.box.position.z = -5.2 - D0 / 2 + depth / 2; cell.tag.scale.z = 1 / depth; cell.tag.position.z = .5 + .012 / depth;
      cell.box.material.color.setHex(n ? (si >= 0 ? 0xf6dfb6 : 0xfffefa) : all ? 0xe9e4d6 : 0xf3efe4); cell.tag.visible = n > 0; });
    marker.position.x = (month + monthPart - COLS / 2) * CW; 
    users.forEach((u, i) => { const p = people[u.id], here = u.join <= day; p.group.visible = here; c.setRing(p, sel === u.id);
      p.lb.set(`${u.name}<small>${here ? t(fmt(mine[i]) + ' 条', `${fmt(mine[i])} ${pl(mine[i], 'record')}`) : t(u.joined + ' 入职', `joins ${u.joined}`)}</small>`, sel === u.id ? 'on' : sel ? 'dim' : ''); });
  },
  panel(s) { const { D, fmt, fact } = c, { su, si, mine, stored, day } = s;
    let h = t('<p>像事务所里的图纸柜：一行是一个项目，一列是一个月，抽屉里放着这个月这个项目的记录，记录越多拉出得越长。选一个人，只有他能看到的那部分被拉出来。</p>',
      '<p>Like the studio’s plan chest: one row per project, one column per month. Each drawer holds that project’s records for that month and slides out further the more it holds. Choose a person and only the part they can see comes out.</p>');
    if (su) { const rows = D.projects.map((p, i) => [p.name, counts[i].flat().filter((r) => r[0] <= day && c.seenBy(r, si)).length]).filter((x) => x[1]).sort((a, b) => b[1] - a[1]);
      h += `<h4>${su.name} · ${su.roleName}</h4>` + fact(t('能看到的记录', 'Records they can see'), fmt(mine[si]) + ' / ' + fmt(stored)) + fact(t('涉及的项目', 'Projects involved'), rows.length) + `<h4>${t('记录最多的项目', 'Projects with the most records')}</h4>` + rows.slice(0, 5).map(([n, v]) => fact(n, fmt(v))).join(''); }
    else h += `<h4>${t('到这一天', 'Up to this day')}</h4>` + fact(t('记录总数', 'Total records'), fmt(stored)) + fact(t('项目（行）', 'Projects (rows)'), D.projects.length) + fact(t('月份（列）', 'Months (columns)'), COLS) +
      t('<p class="hint">抽屉拉出的长度就是记录数。浅色抽屉是空的；选一个人后，暖色抽屉是他看得到的。</p>', '<p class="hint">How far a drawer slides out is its number of records. Pale drawers are empty; with a person chosen, the warm ones are what they can see.</p>');
    return h; },
};
