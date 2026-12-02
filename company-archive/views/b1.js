// B1 · Strata. A section model: people across, months in depth, stacked layers by kind of record.
import { t } from './lang.js';
let c, cols = [], people = {};
const palette = {chat:'#9271e4',mail:'#639ceb',meet:'#ec8175',file:'#e6cfb6',task:'#91d3a4',self:'#f7be64'};
const jelly = {chat:'#8a5cf0',mail:'#3f8ff2',meet:'#f2584a',file:'#f3dcc0',task:'#3fcf7c',self:'#f0901e'};
const STEP = 1.2, H = .022;
// Month totals come from the archive. For a partially elapsed month, count only
// receipts first seen on or before the replay date.
let teamRows = [], receiptMonths = [], showFigure = null;
const detail = document.getElementById('member-memory');
const monthFormat = new Intl.DateTimeFormat(t('zh-CN','en-US'), { month: 'short', year: 'numeric', timeZone: 'UTC' });
function monthLabel(month) {
  return monthFormat.format(new Date(month + '-01T00:00:00Z'));
}
// The people on this page are Between's own 3D characters, drawn here at full sharpness on a warm disc of light.
// So that not everyone carries a drawing roll, a few carry what suits their work; the large figure of the chosen
// person is drawn live and moves a little (typing, a nod, a small swing of the arm).
// The light each person stands on, and which way they are turned (radians; 0 faces the viewer): not all alike.
const LIGHT = { grace: 0xFFD08A, dian: 0xFF8E84, siyi: 0x7BE0A6, kai: 0x7BE0A6, davin: 0xBFD0FF, lucy: 0xFFD08A }, LIGHTS = [0xFFD08A, 0x7BE0A6, 0xBFD0FF, 0xFF8E84];
const TURN = { grace: .5, dian: -.45, siyi: .35, kai: -.2, davin: .15, lucy: -.5 };
const CARRY = { grace: 'laptop', dian: 'tablet', davin: 'tablet', lucy: 'folder' };   // everyone else: the drawing roll
function stage(THREE, dot, live) { const scene = new THREE.Scene();
  // On the live canvas the glow is ordinary see-through colour, which sits cleanly on the page behind it; in the
  // still pictures it adds light, as in the 3D scenes.
  const glow = live ? { blending: THREE.NormalBlending } : { blending: THREE.AdditiveBlending };
  const front = new THREE.DirectionalLight(0xFFF4E2, 1.9); front.position.set(4, 16, 30);
  const key = new THREE.DirectionalLight(0xFFF1DC, 1.5); key.position.set(-10, 20, 12);
  const rim = new THREE.DirectionalLight(0x6FB1FF, .5); rim.position.set(10, 6, -12);
  scene.add(front, key, rim, new THREE.AmbientLight(0xBFD0FF, .55), new THREE.HemisphereLight(0xC8D8FF, 0x141a2a, 1.25));
  const WARM = 0xFFD08A, R = .58, halo = new THREE.Group(); scene.add(halo);
  const flat = (m) => { m.rotation.x = -Math.PI / 2; halo.add(m); return m; };
  [[1, .03, 1], [1.4, .011, .55], [1.82, .008, .3]].forEach(([k, tube, op]) => { const m = new THREE.Mesh(new THREE.TorusGeometry(R * k, tube, 8, 128), new THREE.MeshBasicMaterial({ color: WARM, transparent: true, opacity: op })); m.rotation.x = Math.PI / 2; m.position.y = .03; halo.add(m); });
  flat(new THREE.Mesh(new THREE.CircleGeometry(R, 64), new THREE.MeshBasicMaterial({ color: 0xFFD9A0, transparent: true, opacity: .42, depthWrite: false, ...glow }))).position.y = .02;
  flat(new THREE.Mesh(new THREE.PlaneGeometry(R * 3.5, R * 3.5), new THREE.MeshBasicMaterial({ map: dot, color: WARM, transparent: true, opacity: .5, depthWrite: false, ...glow }))).position.y = .012;
  flat(new THREE.Mesh(new THREE.PlaneGeometry(R * 2.4, R * 2.4), new THREE.MeshBasicMaterial({ map: dot, color: WARM, transparent: true, opacity: .8, depthWrite: false, ...glow }))).position.y = .016;
  scene.userData.tint = (hex) => halo.traverse((m) => { if (m.material) m.material.color.setHex(hex); });
  return scene; }
// A copy of a person's character, standing at the centre, with joints at the neck and shoulders and what they carry.
function figureOf(THREE, id) { const person = people[id], model = person.group.clone();
  model.children[person.group.children.indexOf(person.ring)].visible = false;
  model.visible = true; model.position.set(0, 0, 0); model.rotation.set(0, 0, 0); model.scale.setScalar(1); model.updateWorldMatrix(true, true);
  const kind = CARRY[id] || 'roll', body = model.children.find((x) => x.isGroup);
  const head = new THREE.Group(); head.position.set(0, .92, 0); const arms = [-1, 1].map((sd) => { const a = new THREE.Group(); a.position.set(sd * .24, .79, 0); return a; });
  const parts = [...body.children]; body.add(head, ...arms); model.updateWorldMatrix(true, true);
  for (const m of parts) { const q = m.position;
    if (q.y > .93) head.attach(m);
    else if (Math.abs(q.x) > .2 && q.y > .3 && q.y < .7) { if (Math.abs(q.x) > .28) m.visible = kind === 'roll'; arms[q.x < 0 ? 0 : 1].attach(m); } }
  const grey = new THREE.MeshStandardMaterial({ color: 0xC9CED8, roughness: .5 });
  if (kind === 'laptop') { const laptop = new THREE.Group(); laptop.position.set(0, .5, .36); body.add(laptop);
    laptop.add(new THREE.Mesh(new THREE.BoxGeometry(.34, .02, .22), grey));
    const lid = new THREE.Mesh(new THREE.BoxGeometry(.34, .22, .015), grey); lid.position.set(0, .1, .13); lid.rotation.x = .35; laptop.add(lid);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(.3, .18), new THREE.MeshBasicMaterial({ color: 0xBFE3FF })); screen.position.set(0, .1, .121); screen.rotation.set(.35, Math.PI, 0); laptop.add(screen); }
  if (kind === 'tablet') { const tablet = new THREE.Group(); tablet.position.set(-.03, -.37, .06); tablet.rotation.x = .78; arms[1].add(tablet);
    tablet.add(new THREE.Mesh(new THREE.BoxGeometry(.19, .014, .25), new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: .4 })));
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(.16, .22), new THREE.MeshBasicMaterial({ color: 0x9FDCFF })); glass.rotation.x = -Math.PI / 2; glass.position.y = .008; tablet.add(glass); }
  if (kind === 'folder') { const folder = new THREE.Mesh(new THREE.BoxGeometry(.035, .27, .2), new THREE.MeshStandardMaterial({ color: 0xc9a36a, roughness: .7 })); folder.position.set(.07, -.3, .03); arms[1].add(folder); }
  const seed = (id.charCodeAt(0) * 7 + id.length * 13) % 10; model.rotation.y = TURN[id] ?? (seed % 5 - 2) * .22;
  return { model, kind, body, head, arms, seed, light: LIGHT[id] ?? LIGHTS[seed % LIGHTS.length] }; }
// The pose at a moment t (seconds); t = 0 is the still pose of the small pictures.
function move(f, t) { const w = t + f.seed, [left, right] = f.arms;
  if (f.kind === 'laptop') { const type = t ? Math.sin(w * 9) * .05 : 0; left.rotation.set(-1.12 + type, 0, .16); right.rotation.set(-1.12 - type, 0, -.16); f.head.rotation.set(.3 + Math.sin(w * .8) * .04 * !!t, 0, 0); f.body.rotation.x = .05; }
  else if (f.kind === 'tablet') { right.rotation.set(-1 + Math.sin(w * 1.3) * .05 * !!t, 0, -.1); left.rotation.set(Math.sin(w * 1.3) * .04 * !!t, 0, 0); f.head.rotation.set(.2 + Math.sin(w * .9) * .06 * !!t, Math.sin(w * .5) * .14 * !!t, 0); }
  else if (f.kind === 'folder') { right.rotation.set(-.18 + Math.sin(w * 1.1) * .06 * !!t, 0, -.05); left.rotation.set(Math.sin(w * 1.1 + 1) * .09 * !!t, 0, 0); f.head.rotation.set(0, Math.sin(w * .6) * .2 * !!t, 0); }
  else { left.rotation.set(-.16 + Math.sin(w * 1.2) * .13 * !!t, 0, .04); right.rotation.set(Math.sin(w * 1.2 + 3) * .1 * !!t, 0, 0); f.head.rotation.set(0, Math.sin(w * .5) * .22 * !!t, 0); f.body.rotation.y = Math.sin(w * .6) * .09 * !!t; f.body.position.y = Math.abs(Math.sin(w * 1.2)) * .012 * !!t; } }
const frame = (camera, aspect, tall, lookY) => { const tilt = .37, dist = tall / 2 / Math.tan(camera.fov * Math.PI / 360);
  camera.aspect = aspect; camera.position.set(0, lookY + dist * Math.sin(tilt), dist * Math.cos(tilt)); camera.lookAt(0, lookY, 0); camera.updateProjectionMatrix(); };
// The small pictures (the row of people, and the people in front of the columns): one still image each.
function portraits() {
  const { THREE, renderer, users } = c, shots = {}, scene = stage(THREE, c.dotTexture()), camera = new THREE.PerspectiveCamera(12, 1, .1, 60);
  const size = renderer.getSize(new THREE.Vector2()), ratio = renderer.getPixelRatio(), colour = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
  renderer.setPixelRatio(1); renderer.setClearColor(0x000000, 0); frame(camera, 708 / 498, 1.42, .52); renderer.setSize(708, 498, false);
  for (const u of users) { const f = figureOf(THREE, u.id); move(f, 0); scene.add(f.model); scene.userData.tint(f.light);
    renderer.clear(); renderer.render(scene, camera); shots[u.id] = renderer.domElement.toDataURL('image/png'); scene.remove(f.model); }
  renderer.setPixelRatio(ratio); renderer.setClearColor(colour, alpha); renderer.setSize(size.x, size.y, false);
  return shots;
}
// The large figure of the chosen person: its own small canvas inside the dome, drawn every frame while it is on screen.
function liveFigure(orb) { const { THREE } = c, canvas = document.createElement('canvas'); orb.append(canvas); orb.classList.add('live');
  const draw = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true }); draw.setPixelRatio(Math.min(devicePixelRatio, 2));
  draw.toneMapping = THREE.ACESFilmicToneMapping; draw.toneMappingExposure = 1.05;
  const scene = stage(THREE, c.dotTexture(), true), camera = new THREE.PerspectiveCamera(12, 1, .1, 60), made = {}, still = matchMedia('(prefers-reduced-motion: reduce)');
  let now = null, w = 0, h = 0;
  const tick = (ms) => { requestAnimationFrame(tick); if (!now || detail.hidden || document.hidden) return;
    const cw = orb.clientWidth, ch = orb.clientHeight; if (!cw || !ch) return;
    if (cw !== w || ch !== h) { w = cw; h = ch; draw.setSize(w, h, false); frame(camera, w / h, Math.max(1.9, 2.2 * h / w), .56); }
    move(now, still.matches ? 0 : ms / 1000 + .001); draw.render(scene, camera); };
  requestAnimationFrame(tick);
  return (id) => { if (now) scene.remove(now.model); now = made[id] ||= figureOf(THREE, id); scene.add(now.model); scene.userData.tint(now.light); }; }
function createMemberView() {
  const { THREE, renderer, D, users, FAMILY, css } = c;

  const artwork = JSON.parse(document.getElementById('memory-artwork').textContent);
  const shots = portraits();
  for (const [id, shot] of Object.entries(shots)) { artwork[id] = shot; artwork.strata[id] = shot; }

  const shortNames = {meet:t('会议','Meetings'),file:t('文件','Files'),self:t('工作笔记','Work notes')};
  const map = document.getElementById('map');
  map.style.setProperty('--memory-sky', `url("${artwork.sky}")`);
  for (const f of FAMILY) map.style.setProperty(`--block-${f.key}`, `url("${artwork[f.key]}")`);
  const familyIndex = new Map(FAMILY.flatMap((f, i) => f.kinds.map(kind => [kind, i])));
  teamRows = [...users].sort((a,b) => D.totals[b.id] - D.totals[a.id]).map(u => ({
    u, months: D.months.map(m => FAMILY.map(f => f.kinds.reduce((a,k) => a + (D.seen[u.id]?.[m]?.[k] || 0), 0)))
  }));
  const rowIndex = new Map(teamRows.map(({u}, i) => [u.id, i]));
  receiptMonths = D.months.map(() => []);
  for (const [,id,kind,date] of D.orbReceipts) {
    const row = rowIndex.get(id), family = familyIndex.get(kind);
    if (row !== undefined && family !== undefined) {
      receiptMonths[D.months.indexOf(date.slice(0,7))]?.push({ row, family, day: c.dayOf(date) });
    }
  }
  const teamName = t('整个团队','Whole team');
  document.getElementById('memory-modes').innerHTML = `<button type="button" data-perspective="">${teamName}</button>
    <select hidden aria-label="${t('切换成员视角','Choose member perspective')}"><option value="">${teamName}</option>${teamRows.map(({u}) =>
      `<option value="${u.id}">${u.name}</option>`).join('')}</select>`;
  document.getElementById('memory-key').innerHTML = `<div class="memory-legend"><b class="record-types">${t('记录类型','Record types')}</b>${FAMILY.map(f =>
    `<span title="${f.name}"><i style="--swatch:${palette[f.key] || css(f.color)}"></i>${shortNames[f.key] || f.name}</span>`).join('')}</div>`;
  detail.innerHTML = `<div class="member-strip">${teamRows.map(({u}) =>
    `<button data-perspective="${u.id}"><img alt=""><span><b>${u.name.split(' ')[0]}</b><small></small></span></button>`).join('')}</div>
    <div class="member-analysis"><div class="member-profile"><div class="portrait-orb"><img alt=""></div>
    <h2></h2><p><strong></strong> ${t('条记录','records')}</p></div>
    <div class="member-months">${D.months.map(m =>
      `<div class="member-month"><div class="bar-track"><div class="memory-stack">${FAMILY.map(f =>
        `<i style="--face:var(--block-${f.key});--type:${palette[f.key] || css(f.color)}"></i>`).join('')}</div></div><time datetime="${m}">${monthLabel(m)}</time></div>`).join('')}</div></div>`;
  const missing = [];
  for (const row of teamRows) {
    row.button = detail.querySelector(`[data-perspective="${row.u.id}"]`);
    const thumbnail = artwork[row.u.id];
    if (artwork.strata[row.u.id]) {
      const label = people[row.u.id].lb;
      label.el.innerHTML = `<button data-perspective="${row.u.id}"><span>${row.u.name.split(' ')[0]} <small></small></span><img alt="" src="${artwork.strata[row.u.id]}"></button>`;
      row.badge = label.el.querySelector('small');
    }
    if (thumbnail) {
      row.button.querySelector('img').src = thumbnail;
      row.portrait = thumbnail;
      row.hasHero = false;   // the dome behind the large picture is drawn by the page, for everyone alike
    } else {
      missing.push(row);
    }
  }
  showFigure = liveFigure(detail.querySelector('.portrait-orb'));
  if (!missing.length) return;
  const portraitScene = new THREE.Scene();

  portraitScene.add(new THREE.HemisphereLight(0xfff1df,0xb6bddc,2.1));
  const light = new THREE.DirectionalLight(0xffe7c6,2.2); light.position.set(-2,4,3); portraitScene.add(light);
  const camera = new THREE.OrthographicCamera(-.74,.74,.74,-.74,.1,15);
  camera.position.set(.85,1.15,3.3); camera.lookAt(0,.51,0);
  const size = renderer.getSize(new THREE.Vector2());
  renderer.setSize(320,320,false);
  missing.forEach(row => {
    const person = people[row.u.id];
    const model = person.group.clone();
    model.children[person.group.children.indexOf(person.ring)].visible = false;
    model.position.set(0,0,0); model.scale.setScalar(1); portraitScene.add(model);
    renderer.render(portraitScene,camera);
    row.portrait = renderer.domElement.toDataURL();
    row.button.querySelector('img').src = row.portrait;
    portraitScene.remove(model);
  });
  renderer.setSize(size.x,size.y,false);
}
function updateMemory(s) {
  const { FAMILY, fmt } = c;
  const partial = teamRows.map(() => FAMILY.map(() => 0));
  for (const receipt of receiptMonths[s.month] || []) {
    if (receipt.day <= s.day) partial[receipt.row][receipt.family]++;
  }
  const zero = FAMILY.map(() => 0);
  const visible = teamRows.map((row,i) => row.months.map((full,m) => m < s.month ? full : m === s.month ? partial[i] : zero));
  const sum = values => values.reduce((n,v) => n + v,0);
  const active = teamRows.findIndex(row => row.u.id === s.sel);
  const memberView = active >= 0;
  detail.hidden = !memberView;
  document.body.dataset.memoryMode = memberView ? 'member' : 'strata';
  teamRows.forEach(({u,button,badge},i) => {
    const total = fmt(visible[i].reduce((n,v) => n + sum(v),0));
    if (badge) badge.textContent = total;
    else people[u.id].lb.set(`${u.name.split(' ')[0]}<small>${total}</small>`);
    button.querySelector('small').textContent = total;
    button.setAttribute('aria-pressed', i === active);
  });
  const legend = document.querySelector('.memory-legend');
  const legendParent = memberView ? detail.querySelector('.member-analysis') : document.getElementById('memory-key');
  if (legend.parentElement !== legendParent) legendParent.append(legend);
  const switcher = document.querySelector('#memory-modes button');
  switcher.hidden = !memberView;
  const picker = document.querySelector('#memory-modes select');
  picker.hidden = memberView;
  picker.value = '';
  if (memberView) {
    const { u, portrait, hasHero, button } = teamRows[active];
    const picture = detail.querySelector('.portrait-orb img');
    if (picture.dataset.member !== u.id) {
      picture.parentElement.classList.toggle('full-portrait', !!hasHero);
      picture.src = portrait; showFigure?.(u.id);
      picture.dataset.member = u.id;
      detail.querySelector('h2').textContent = u.name;
    }
    detail.querySelector('.member-profile strong').textContent = button.querySelector('small').textContent;
    const months = visible[active];
    const peak = Math.max(1,...months.map(sum));
    detail.querySelectorAll('.member-month').forEach((column,m) => {
      const counts = months[m], total = sum(counts), stack = column.querySelector('.memory-stack');
      column.title = `${column.querySelector('time').textContent} · ${fmt(total)}`;
      column.setAttribute('aria-label',column.title);
      stack.style.height = (total / peak * 94) + '%';
      counts.forEach((v,k) => { stack.children[k].style.flexGrow = v; stack.children[k].hidden = !v; });
    });
  }
  return visible;
}

// The bevel catches the scene light while the opaque faces hide deeper layers.
function solidLayer(THREE, width, height, depth, material) {
  const bevel = .075;
  const lip = Math.min(bevel, height * .22);
  const x = width / 2 - bevel, z = depth / 2 - bevel;
  const face = new THREE.Shape();
  face.moveTo(-x, -z);
  face.lineTo(x, -z);
  face.lineTo(x, z);
  face.lineTo(-x, z);
  face.closePath();
  const geometry = new THREE.ExtrudeGeometry(face, {
    depth: height - 2 * lip, bevelThickness: lip, bevelSize: bevel, bevelSegments: 3
  });
  geometry.center();
  geometry.rotateX(-Math.PI / 2);
  return new THREE.Mesh(geometry, material);
}

export default {
  name: t('记忆地层', 'Memory strata'), idea: t('剖面模型 · 层叠 · 生长', 'Section model · layers · growth'), theme: 'dark', camera: { t: [0, 1.4, 1], r: 33, th: -.55, ph: .98 },
  // Seen from the front left corner, so the months run across the picture and the people stand in a row at the near end.
  teamCamera: { t: [1, -2.5, 3.2], r: 176, th: -1.05, ph: 1.2, fov: 6.84, roll: 0 },
  get still() { return document.body.classList.contains('team-memory'); },
  build(ctx, g) { c = ctx; const { THREE, D, users, FAMILY } = c;
    const embedded = document.body.classList.contains('team-memory');
    // Jelly: clear, glossy and lit from inside, so the layers below show faintly through the ones above.
    const finishes = embedded ? FAMILY.map(f => new THREE.MeshPhysicalMaterial({
      color: jelly[f.key] || f.color, emissive: jelly[f.key] || f.color, emissiveIntensity: .26, roughness: .1, metalness: 0,
      clearcoat: 1, clearcoatRoughness: .08, transparent: true, opacity: .86, fog: false
    })) : [];
    const lane = embedded ? 5.3 : 2.3, step = embedded ? 2.97 : STEP;
    const n = D.months.length, w = users.length * lane, d = n * step;
    const base = new THREE.Mesh(new THREE.BoxGeometry(w + (embedded ? 8.4 : 1.6), embedded ? .27 : .12, d + (embedded ? 16.5 : 4.4)), new THREE.MeshStandardMaterial({ color: embedded ? 0x202134 : 0x1c3449, roughness: .4, metalness: .25 })); base.position.set(embedded ? -1.7 : 0, embedded ? -.16 : -.09, embedded ? 3.4 : .9); g.add(base);
    if (embedded) {
      base.material.color.setHex(0x1d2040); base.material.roughness = .22; base.material.metalness = .45;
      base.add(new THREE.LineSegments(new THREE.EdgesGeometry(base.geometry), c.lineMat(0xb5b2cc,.36)));
    }
    const grid = [];
    for (let i = 0; i <= users.length; i++) { const x = (i - users.length / 2) * lane; grid.push(x, 0, -d / 2, x, 0, d / 2); }
    for (let m = 0; m <= n; m++) { const z = (m - n / 2) * step; grid.push(-w / 2, 0, z, w / 2, 0, z); }
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(grid, 3)); g.add(new THREE.LineSegments(gg, c.lineMat(embedded ? 0xb4b1c6 : 0xFFD08A, embedded ? .23 : .13)));
    [...users].sort((a, b) => D.totals[b.id] - D.totals[a.id]).forEach((u, i) => { const x = (i - (users.length - 1) / 2) * lane * (embedded ? .95 : 1) + (embedded ? .85 : 0);
      D.months.forEach((mo, m) => { const z = (m - (n - 1) / 2) * step; let y = 0; const parts = [];
        FAMILY.forEach((f, familyIndex) => { const cnt = f.kinds.reduce((a, k) => a + (D.seen[u.id][mo][k] || 0), 0); if (!cnt) return; const h = cnt * H;
          const mesh = embedded
            ? solidLayer(THREE, 2.5, h, step * .85, finishes[familyIndex])
            : new THREE.Mesh(new THREE.BoxGeometry(lane * .62, h, step * .72), new THREE.MeshPhysicalMaterial({ color: new THREE.Color(f.color).multiplyScalar(.40), emissive: f.color, emissiveIntensity: .22, roughness: .19, metalness: .32, clearcoat: 1, transparent: true }));
          if (!embedded) mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), c.lineMat(f.color,.28)));
          mesh.position.set(x, y + h / 2, z); if (embedded) mesh.userData.personId = u.id; mesh.userData.family = familyIndex; mesh.userData.count = cnt; mesh.userData.y = y + h / 2; y += h + .012; g.add(mesh); parts.push(mesh); });
        cols.push({ u: u.id, m, parts }); });
      const z = n / 2 * step + (embedded ? 4.65 : 1.3); people[u.id] = { ...c.person(g, u, { x, z, scale: embedded ? 1.25 : 1 }), lb: c.label(new THREE.Vector3(x, embedded ? .01 : 1.55, z), embedded ? "strata-person" : "") }; });
    D.months.forEach((mo, m) => {
      if (!embedded && m % 2 !== 0) return;
      const pos = new THREE.Vector3(-w / 2 - (embedded ? 2.35 : 1.1), .1, (m - (n - 1) / 2) * step);
      if (embedded) {
        // Lift the far end of the axis to clear the rear layers in perspective.
        const depthFraction = m / Math.max(1, n - 1);
        pos.y += 1.15 * (1 - depthFraction);
        pos.x += 2.8 - 1.7 * depthFraction;
      }
      c.label(pos, 'plain').set(embedded ? monthLabel(mo) : mo.replace('-', '.'));
    });
    if (embedded) createMemberView();
  },
  update(s) { const { users, fmt } = c, { sel, day, mine, month, monthPart } = s;
    if (teamRows.length) {
      const counts = updateMemory(s);
      if (s.sel) return;
      const byId = new Map(teamRows.map(({u},i) => [u.id,counts[i]]));
      for (const cl of cols) {
        let y = 0;
        for (const mesh of cl.parts) {
          const count = byId.get(cl.u)[cl.m][mesh.userData.family], h = count * H;
          mesh.visible = count > 0;
          mesh.scale.y = count / mesh.userData.count;
          mesh.position.y = y + h / 2;
          if (count) y += h + .012;
        }
      }
      for (const row of teamRows) {
        people[row.u.id].group.visible = !row.badge && row.u.join <= day;
        people[row.u.id].lb.hidden = row.u.join > day;
      }
      return;
    }
    cols.forEach((cl) => cl.parts.forEach((m) => { const part = cl.m === month ? Math.max(.05, monthPart) : 1; m.visible = cl.m <= month; m.scale.y = part; m.position.y = m.userData.y * part;
      const on = !sel || sel === cl.u; m.material.opacity = on ? .95 : .12; m.children[0].visible = on; m.material.emissiveIntensity = on ? .22 : .04; }));
    users.forEach((u, i) => { const p = people[u.id], here = u.join <= day; p.group.visible = here; c.setRing(p, sel === u.id);
      p.lb.set(`${u.name.split(' ')[0]}<small>${here ? fmt(mine[i]) : t(u.joined.slice(5) + ' 入职', `joins ${u.joined.slice(5)}`)}</small>`, sel === u.id ? 'on' : sel ? 'dim' : ''); });
  },
  panel(s) { const { users, fmt, fact } = c, { su, si, mine, day } = s;
    return t('<p>像一张剖面模型：横向是每个人，纵深是月份，高度是这个月进入这个人记忆的记录数，颜色是记录类型。拖动时间，地层逐月长高。</p>',
      '<p>A section model: the people run across, the months run front to back, height is the number of records that entered that person’s memory that month, and colour is the kind of record. Drag the time bar and the strata grow month by month.</p>') +
      (su ? `<h4>${su.name} · ${su.roleName}</h4>` + fact(t('到这一天的记录', 'Records to this day'), fmt(mine[si])) + fact(t('入职日期', 'Joined'), su.joined)
        : `<h4>${t('到这一天', 'Up to this day')}</h4>` + users.map((u, k) => [u, mine[k]]).sort((a, b) => b[1] - a[1]).map(([u, v]) => fact(u.name, u.join > day ? t('未入职', 'Not yet joined') : fmt(v))).join('')) +
      c.legend() + (!users.some((u) => u.id === 'noah') ? '' : t('<p class="hint">每个人的记录按“首次看到”的月份计入，所以 Noah 的地层从 2026 年 8 月才开始。</p>', '<p class="hint">Each record counts in the month a person first saw it, so Noah’s strata only begin in August 2026.</p>')); },
};
