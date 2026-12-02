import * as THREE from './vendor/three.module.js';
import { createCharacter } from './characters.js';

// A fine dashed gold line from each desk companion to my ring, with a small arrowhead pointing at whoever has to
// act next: toward me when I owe them something (To do), toward them when I am waiting on them (Awaiting them),
// both ends for both. The disc under the person keeps the blue for waiting.
const TODO = 0xffd08a,WAITING = 0x9cb5dc,LINE = 0xffd590,ME_RING = 1.12,STEPS = 48,DOTS = 170;
let glowTexture = null;
function glow() {
  if (glowTexture) return glowTexture;
  const c = document.createElement('canvas');c.width = c.height = 64;const x = c.getContext('2d'),g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');g.addColorStop(.3, 'rgba(255,255,255,.6)');g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;x.fillRect(0, 0, 64, 64);return glowTexture = new THREE.CanvasTexture(c);
}
function makeLink(scene) {
  // a faint thread, and glowing dots along it so the line reads at any distance
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(Array.from({ length: STEPS + 1 }, () => new THREE.Vector3())),
    new THREE.LineBasicMaterial({ color: LINE, transparent: true, opacity: .12, depthWrite: false, blending: THREE.AdditiveBlending }));
  const dots = new THREE.Points(new THREE.BufferGeometry().setFromPoints(Array.from({ length: DOTS }, () => new THREE.Vector3())),
    new THREE.PointsMaterial({ color: LINE, map: glow(), size: .05, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending }));
  const haze = new THREE.Points(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 60 }, () => new THREE.Vector3())),
    new THREE.PointsMaterial({ color: 0xffc46b, map: glow(), size: .3, transparent: true, opacity: .1, depthWrite: false, blending: THREE.AdditiveBlending }));
  // a solid, pale-gold arrowhead with a little glow behind it
  const head = () => {const m = new THREE.Mesh(new THREE.ConeGeometry(.1, .3, 3), new THREE.MeshBasicMaterial({ color: 0xffe6b8, transparent: true, opacity: 1, depthWrite: false }));
    m.geometry.rotateX(Math.PI / 2);m.scale.y = .35;
    const g = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), color: 0xffc46b, transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending }));g.scale.setScalar(.55);m.add(g);return m;};
  const toMe = head(),toThem = head();
  const spark = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), color: TODO, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));spark.scale.setScalar(.16);
  const group = new THREE.Group();group.add(line, haze, dots, toMe, toThem, spark);group.visible = false;scene.add(group);
  return { group, line, dots, haze, toMe, toThem, spark, curve: new THREE.QuadraticBezierCurve3(new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()), seed: Math.random() };
}
function placeLink(link, from, row, time) {
  const mine = row.mine.length > 0,waiting = row.waiting.length > 0;
  const dir = new THREE.Vector3(from.x, 0, from.z).normalize();
  const a = new THREE.Vector3(from.x, from.y + .06, from.z).addScaledVector(dir, -.7); // the edge of their disc
  // the edge of my ring, entry points spread round it by height so the lines do not meet in one spot
  const turn = Math.max(-.6, Math.min(.6, (from.y - 1.75) * .3)),c = Math.cos(turn),sn = Math.sin(turn);
  const b = new THREE.Vector3(dir.x * c - dir.z * sn, 0, dir.x * sn + dir.z * c).multiplyScalar(ME_RING).setY(.06);
  // a gentle arc, bowed a little to one side and lifted off the ground
  const len = a.distanceTo(b),side = new THREE.Vector3(-dir.z, 0, dir.x),mid = a.clone().lerp(b, .5).addScaledVector(side, len * .26);mid.y = (a.y + b.y) / 2 + .12 + len * .02;
  link.curve.v0.copy(a);link.curve.v1.copy(mid);link.curve.v2.copy(b);
  link.line.geometry.setFromPoints(link.curve.getPoints(STEPS));
  // dashes: runs of three dots along the curve with a gap of two after each run
  const pts = link.curve.getSpacedPoints(Math.round(DOTS * 5 / 3)).filter((_, i) => i % 5 < 3).slice(0, DOTS);
  link.haze.geometry.setFromPoints(link.curve.getSpacedPoints(59));
  while (pts.length < DOTS) pts.push(pts[pts.length - 1]);link.dots.geometry.setFromPoints(pts);
  const aim = (cone, t, back) => {const p = link.curve.getPoint(t),q = link.curve.getPoint(back);cone.position.copy(p);cone.lookAt(p.clone().multiplyScalar(2).sub(q));};
  link.toMe.visible = false;link.toThem.visible = false;link.spark.visible = false;   // lines only, no arrows
  aim(link.toMe, .9, .84);aim(link.toThem, .1, .16);   // near the receiving end, like the reference
  // a spark travels the line in the direction of the arrow
  const t = (time * .35 + link.seed) % 1;link.spark.position.copy(link.curve.getPoint(mine ? t : 1 - t));link.spark.material.color.set(LINE);
  link.group.visible = true;
}

// Desk companions have their own display positions; the relationship layout is untouched.
export function createDeskCompanions({ scene, labels, people, onSelect }) {
  const pool = new Map(),projected = new THREE.Vector3();
  const pageSize = 4;
  let rows = [],page = 0,selected = null;
  const pager = document.createElement('div');pager.className = 'uv2-desk-pager';pager.hidden = true;
  const previous = document.createElement('button'),next = document.createElement('button'),count = document.createElement('span');
  previous.textContent = '‹';previous.setAttribute('aria-label', 'Previous people with open items');
  next.textContent = '›';next.setAttribute('aria-label', 'Next people with open items');
  pager.append(previous, count, next);labels.append(pager);
  previous.onclick = () => {page--;};next.onclick = () => {page++;};
  // A constellation floating to my left: each person on their own disc of light at a different height, all about
  // as far from the camera as I am, so they keep the same size. Lowest and nearest first, highest last.
  const slots = [[-2.45, .1, -.25], [-3.55, 1.45, -.9], [-1.95, 2.7, -1.4], [-3.95, 3.0, -2.1]];   // kept close so the group fits a laptop screen beside the Today panel
  function make(id) {
    const group = new THREE.Group();scene.add(group);group.scale.setScalar(.92);
    const character = createCharacter(group, people[id], 0x86b6ff);
    // the disc they float on: a soft pool of light and three thin rings, in the colour of what is open with them
    const disc = new THREE.Group();group.add(disc);
    const shine = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.3), new THREE.MeshBasicMaterial({ map: glow(), color: TODO, transparent: true, opacity: .5, depthWrite: false, blending: THREE.AdditiveBlending }));
    shine.rotation.x = -Math.PI / 2;shine.position.y = .01;disc.add(shine);
    const core = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 1.05), new THREE.MeshBasicMaterial({ map: glow(), color: 0xfff1d6, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending }));
    core.rotation.x = -Math.PI / 2;core.position.y = .015;disc.add(core);
    const rings = [[.52, .03, 1], [.8, .008, .4]].map(([r, t, o]) => {const m = new THREE.Mesh(new THREE.TorusGeometry(r, t, 8, 72), new THREE.MeshBasicMaterial({ color: TODO, transparent: true, opacity: o }));m.rotation.x = Math.PI / 2;m.position.y = .02;disc.add(m);return m;});
    const button = document.createElement('button');button.className = 'uv2-desk-person';button.dataset.deskPerson = id;
    const badge = document.createElement('span'),name = document.createElement('b'),summary = document.createElement('small');
    badge.className = 'uv2-desk-person-badge';name.textContent = people[id].name;
    // a second mark beside the first, for someone I owe something and am also waiting on
    const also = document.createElement('span');also.className = 'uv2-desk-person-badge also';also.textContent = '◷';also.hidden = true;
    button.append(badge, also, name, summary);button.onclick = () => onSelect(id);labels.append(button);
    const obj = { group, button, badge, also, summary, character, shine, rings, link: makeLink(scene) };pool.set(id, obj);return obj;
  }
  return {
    update(nextRows, selectedId) {
      const changed = rows.map((r) => r.id).join('|') !== nextRows.map((r) => r.id).join('|');
      rows = nextRows;selected = selectedId;if (changed) page = 0;
      page = Math.min(page, Math.max(0, Math.ceil(rows.length / pageSize) - 1));
      for (const row of rows) {
        const o = pool.get(row.id) || make(row.id);
        const text = [row.mine.length ? `To do (${row.mine.length})` : '', row.waiting.length ? `Awaiting them (${row.waiting.length})` : ''].filter(Boolean).join(' · ');
        o.badge.textContent = row.mine.length ? '!' : '◷';o.also.hidden = !(row.mine.length && row.waiting.length);
        o.character.ring?.material.color.set(row.mine.length ? 0xffd08a : 0x9cb5dc);
        // discs stay warm gold for everyone, as in the reference; the blue lives on the 'Awaiting them' chip
        o.button.classList.toggle('waiting', !row.mine.length);
        o.button.classList.toggle('selected', selected === row.id);
        o.button.setAttribute('aria-label', `${people[row.id].name} · ${text}`);
        o.button.setAttribute('aria-pressed', String(selected === row.id));
        o.summary.replaceChildren();
        for (const [tone, label, items] of [['mine', 'To do', row.mine], ['waiting', 'Awaiting them', row.waiting]]) {
          if (!items.length) continue;
          const status = document.createElement('span');
          status.className = `desk-summary-${tone}`;
          status.textContent = `${label} (${items.length})`;
          o.summary.append(status);
        }
        const overdue = [...row.mine, ...row.waiting].filter((item) => item.overdue).length;
        if (overdue) {
          const status = document.createElement('span');status.className = 'desk-summary-overdue';
          status.textContent = `Overdue ${overdue}`;o.summary.append(status);
          o.button.setAttribute('aria-label', `${people[row.id].name} · ${text} · Overdue ${overdue}`);
        }
      }
    },
    frame(camera, width, height, visible) {
      for (const o of pool.values()) {o.group.visible = false;o.button.hidden = true;o.link.group.visible = false;}
      pager.hidden = !visible || rows.length <= pageSize;
      if (!visible) return;
      previous.disabled = page === 0;next.disabled = (page + 1) * pageSize >= rows.length;count.textContent = `${page + 1} / ${Math.ceil(rows.length / pageSize)} · ${rows.length} ${rows.length === 1 ? 'person' : 'people'} with open items`;
      pager.style.left = width * .5 + 'px';pager.style.top = '88px';
      rows.slice(page * pageSize, page * pageSize + pageSize).forEach((row, i) => {
        const o = pool.get(row.id),position = slots[i];
        o.group.visible = true;o.group.position.set(...position);placeLink(o.link, o.group.position, row, performance.now() / 1000);
        const toCamera = Math.atan2(camera.position.x - position[0], camera.position.z - position[2]),toMe = Math.atan2(-position[0], -position[2]);
        o.group.rotation.y = toCamera + Math.atan2(Math.sin(toMe - toCamera), Math.cos(toMe - toCamera)) * .3;
        projected.copy(o.group.position).project(camera);
        o.button.hidden = projected.z < -1 || projected.z > 1;
        o.button.style.left = (projected.x * .5 + .5) * width + 'px';o.button.style.top = (-projected.y * .5 + .5) * height + 'px';
      });
    }
  };
}
