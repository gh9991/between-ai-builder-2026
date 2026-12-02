// Entry point: navigation (select a person / organisation / project, switch view), global bindings and startup.
// Module map — state.js: data + shared state · format.js: DOM helpers · records.js: record modal and cards ·
// panels.js: right-hand panel and search · sidebar.js: left sidebar and project rail · scene3d.js: Three.js world ·
// timeline.js: selected day, refresh, replay and timeline controls.
import { mountContributions, showContributionEntry } from './universe2-contributions.js';
import { $, el } from './format.js';
import { renderPanel } from './panels.js';
import { openSearch } from './universe2-search.js';
import { openGallery, closeGallery, refreshGallery, galleryOpen } from './universe2-gallery.js';
import { renderSidebar, renderProjectRail } from './sidebar.js';
import { initScene, updateScene, setCameraTarget, resetOrbit, bindSceneControls } from './scene3d.js';
import { refresh, pause, bindTimeline } from './timeline.js';
import { bindArchiveCalendar } from './universe2-calendar.js';
import { beginPersonVisit } from './person-view.js';
import { modal } from './records.js';
import { mountUniverse, refreshUniverse, setUniverseView, findStyle } from './universe2.js';
import { mountStyleBar } from './styles/style-bar.js';
import { state, actions, CONFIG, PERSONA_ID, activeNodes, DATA } from './state.js';

function selectPerson(id) {
  if (!state.snapshot.connections.nodes.some((n) => n.person_id === id)) return;
  if (!activeNodes().some((n) => n.person_id === id)) state.selectedProject = null;
  state.selectedPerson = id;
  state.selectedOrg = null;
  state.detailMode = 'person';
  state.personTab = 'projects';
  beginPersonVisit(id);
  renderPanel();
  renderSidebar();
  updateScene();
  document.querySelector('.detail-panel').scrollTop = 0;
}

function selectOrg(id) {
  state.selectedOrg = id;
  state.selectedPerson = null;
  state.selectedProject = null;
  state.detailMode = 'org';
  setView('network');
  renderSidebar();
  renderPanel();
  updateScene();
}

function selectProject(id) {
  pause();
  state.selectedProject = id;
  state.selectedPerson = null;
  state.selectedOrg = null;
  state.detailMode = 'project';
  setView('network');
  refresh();
  document.querySelector('.detail-panel').scrollTop = 0;
}

// The timeline page reads the whole archive, so it starts loading in the background once the app is up;
// opening the tab then only shows it.
function loadTimeline() {
  const f = $('timelineFrame');
  if (!f.src) f.src = `styles/timeline.html?embed=1&theme=dark&lang=en&mode=${encodeURIComponent(new URLSearchParams(location.search).get('mode') || 'demo')}&v=20261017-en3&scenario=${encodeURIComponent(new URLSearchParams(location.search).get('scenario') || 'architect')}`;
}
// Project Timeline opens in place under the header (styles/timeline.html in embed mode, same scenario).
function showTimeline(on) {
  if (on) {showContributionEntry(false);showMemory(false);showTool(false);}
  const f = $('timelineFrame');
  if (on) loadTimeline();
  if (on) {const top = document.querySelector('header').getBoundingClientRect().bottom;f.style.top = top + 'px';f.style.height = `calc(100dvh - ${top}px)`;}
  f.hidden = !on;
  if (on) {document.querySelector('.uv-modes').hidden = true;showGallery(false);}
  $('timelineView').classList.toggle('active', on);
  if (on) {$('deskView').classList.remove('active');$('networkView').classList.remove('active');}
}

// Company (managers only) opens the company archive as its own full-screen view, the same way LLM Wiki opens: the page
// served at /archive/, with Team Pulse under its Tools button. Its Back button posts 'between-company-back'.
// While a full-screen view (LLM Wiki, My Team) is open, the page underneath is not drawn at all: left visible, its
// moving labels and 3D canvas could flash through the frame for a moment. `after` waits for the frame's fade-in.
let coverTimer = 0;
function cover(on, after = 0) {
  clearTimeout(coverTimer);
  if (!on) return document.body.classList.remove('uv2-covered');
  coverTimer = setTimeout(() => document.body.classList.add('uv2-covered'), after);
}
function showCompany(on) {
  const f = $('companyFrame');
  if (on && !f.hasAttribute('src')) f.src = `/archive/?embed=1&lang=en&me=${encodeURIComponent(PERSONA_ID)}`;
  f.hidden = !on; cover(on);
  if (on) f.focus();
}

// LLM Wiki opens as its own full-screen view over the product page: the static memory page (memory/), which holds
// Grace's memory only. Its Back button posts 'between-memory-back' and the view underneath is shown again as it was left.
function showMemory(on) {
  const f = $('memoryFrame');
  f.hidden = !on;
  if (!on) {
    cover(false);
    $('memoryView').focus();
    return;
  }
  function reveal() {
    f.style.opacity = '';
    if (f.hidden) return;
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      f.animate([{opacity:0}, {opacity:1}], {duration:320, easing:'ease-out'});
    }
    cover(true, 360);
    f.contentWindow.postMessage({type:'between-memory-enter'}, location.origin);
    f.focus();
  }
  if (!f.hasAttribute('src')) {
    // Keep the desk visible until the map and its textures are loaded.
    f.style.opacity = '0';
    f.addEventListener('load', reveal, {once:true});
    f.src = 'memory/';
  } else if (f.style.opacity !== '0') {
    reveal();
  }
}

// Tasks (Tool 1 of the company page's New tools) opens in place under the header, in a frame on this person's side
// and on the day shown here. The company page is only served next to /u/<user>/, so the tab is hidden anywhere else.
const TOOL_EPOCH = Date.UTC(2025, 8, 1);
function showTool(on, task) {
  const f = $('toolFrame');
  if (on) {
    showContributionEntry(false);showTimeline(false);showGallery(false);showMemory(false);
    const day = Math.round((Date.parse(DATA.snapshots[state.dayIndex].date + 'T00:00:00Z') - TOOL_EPOCH) / 864e5);
    const src = `/company/?view=tools&only=1&embed=1&lang=en&me=${encodeURIComponent(PERSONA_ID)}&day=${day}`;
    // A task to open goes in the address on first load; a frame already on this day is told by message, without loading again.
    if (f.dataset.src !== src) {f.dataset.src = src;f.src = src + (task ? `&task=${encodeURIComponent(task)}` : '');}
    else if (task) f.contentWindow.postMessage({ betweenTool: 'task', id: task }, location.origin);
    const top = document.querySelector('header').getBoundingClientRect().bottom;f.style.top = top + 'px';f.style.height = `calc(100dvh - ${top}px)`;
    document.querySelector('.uv-modes').hidden = true;
    ['deskView', 'networkView', 'timelineView', 'galleryView'].forEach((id) => $(id).classList.remove('active'));
  }
  f.hidden = !on;
  $('toolView').classList.toggle('active', on);
}

// Directory opens in place under the header, like the timeline; choosing a card returns to Connections.
function showGallery(on) {
  if (on) showContributionEntry(false);
  if (on) {showTool(false);showTimeline(false);showMemory(false);openGallery();document.querySelector('.uv-modes').hidden = true;} else closeGallery();
  $('galleryView').classList.toggle('active', on);
  if (on) ['deskView', 'networkView', 'timelineView'].forEach((id) => $(id).classList.remove('active'));
}

function setView(v) {
  showTimeline(false);showGallery(false);showMemory(false);showTool(false);
  state.view = v;
  showContributionEntry(v === 'desk');
  if (STYLE !== 'classic') setUniverseView(v);
  resetOrbit();
  $('deskView').classList.toggle('active', v === 'desk');
  $('networkView').classList.toggle('active', v === 'network');
  $('sceneEyebrow').textContent = v === 'desk' ? 'A PLACE FOR YOUR WORK' : 'PEOPLE, PROJECTS & POSSIBILITIES';
  $('sceneTitle').textContent = v === 'desk' ? 'Start from my desk.' : 'Work is what connects us.';
  $('sceneSubtitle').textContent = v === 'desk' ? 'Today’s work, and the memory of how you got here.' : 'Drag through time and watch shared work unfold.';
  $('sceneHint').textContent = v === 'desk' ? 'Click a desk entry to go back to your work, notes or contacts.' : 'Click a person to review shared projects · drag to rotate · scroll to zoom';
  renderProjectRail();
  updateScene();
  setCameraTarget();
}

function clearSelection() {
  state.selectedPerson = null;
  state.selectedOrg = null;
  state.selectedProject = null;
  state.detailMode = 'overview';
  refresh();
}

Object.assign(actions, { selectPerson, selectOrg, selectProject, setView, clearSelection, pause, renderPanel });

// Visual style: the top bar switches between the classic Between and the immersive styles in universe.js.
// Every style reads the same scenario data; ?style=<id> remembers the choice.
const STYLE = 'universe'; // This entry always opens the independent second universe.
function bindStyleSwitch() {
  if ($('styleBar')) mountStyleBar('universe2', '');
}

function bind() {
  bindTimeline();
  bindSceneControls();
  $('deskView').onclick = () => {pause();clearSelection();setView('desk');};
  $('networkView').onclick = () => setView('network');
  $('timelineView').onclick = () => {pause();showTimeline(true);};
  $('toolView').hidden = !location.pathname.startsWith('/u/');
  if (!$('toolView').hidden) actions.openTool = (id) => {pause();showTool(true, id);};
  $('toolView').onclick = () => {pause();showTool(true);};
  // The company view is for people who lead a team: it is not on the page of someone with nobody reporting to them.
  $('companyView').hidden = !location.pathname.startsWith('/u/') || !DATA.people.some((p) => p.reports_to === PERSONA_ID);
  $('companyView').onclick = () => {pause();showCompany(true);};
  // Who is signed in; the chip leads back to the sign-in page (/u/), where another person can be chosen.
  const me = DATA.people.find((p) => p.id === PERSONA_ID);
  if (me) {
    const chip = $('accountChip');
    chip.querySelector('i').textContent = me.name.split(/\s+/).map((x) => x[0]).join('').slice(0, 2).toUpperCase();
    chip.querySelector('span').textContent = me.name.split(/\s+/)[0];
    chip.title = `Signed in as ${me.name} · sign out or switch account`;
    chip.setAttribute('aria-label', chip.title);
    chip.hidden = false;
  }
  $('galleryView').onclick = () => {pause();showGallery(true);};
  // Tasks and the team pages are separate pages, opened in a frame on the first click. Once this page has settled, their
  // files and data are fetched into the browser's cache, so that click does not wait for the network. The server lists
  // each page's scripts in the Link header of the page; a server that sends no such header is simply not warmed.
  const warm = async (page, data) => {
    try {
      const res = await fetch(page, { method: 'HEAD' });
      const urls = [...(res.headers.get('Link') || '').matchAll(/<([^>]+)>;\s*rel=(?:modulepreload|preload)/g)].map((m) => m[1]);
      if (urls.length) await Promise.all([...urls, data].map((url) => fetch(url).then((r) => r.arrayBuffer()).catch(() => {})));
    } catch {/* the pages still load when opened */}
  };
  setTimeout(async () => {
    const day = DATA.snapshots[state.dayIndex].date,me = encodeURIComponent(PERSONA_ID);
    await warm(`/company/?view=tools&only=1&embed=1&lang=en&me=${me}`, `/company/api/data?day=${day}`);
    if (!$('companyView').hidden) await warm(`/archive/?embed=1&lang=en&me=${me}`, `/archive/api/data?day=${DATA.snapshots.at(-1).date}`);
  }, 2500);
  $('memoryView').hidden = PERSONA_ID !== 'grace';
  $('memoryView').onclick = () => {pause();showMemory(true);};
  window.addEventListener('message', (e) => {if (e.origin !== location.origin) return;if (e.data?.type === 'between-memory-back') showMemory(false);if (e.data?.type === 'between-company-back') showCompany(false);});
  actions.onGalleryClose = (v) => setView(v);
  $('backPanel').onclick = clearSelection;
  $('clearFilter').onclick = clearSelection;
  $('searchButton').onclick = openSearch;
  $('closeModal').onclick = () => $('recordDialog').close();
  $('aboutButton').onclick = () => {
    const root = modal('About this work world', 'ABOUT THIS PROTOTYPE');
    (CONFIG.about || []).forEach((t) => root.append(el('p', '', t)));
  };
  document.addEventListener('keydown', (e) => {
    // ⌘K or ⌘F (Ctrl on Windows) opens the app's own search instead of the browser's find bar.
    if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && ['k', 'f'].includes(e.key.toLowerCase())) {e.preventDefault();openSearch();}
    if (e.key === 'Escape') {pause();if (galleryOpen()) setView(state.view);}
  });
  document.addEventListener('visibilitychange', () => {if (document.hidden) pause();});
}

try {
  bind();
  const syncCalendar = bindArchiveCalendar();
  bindStyleSwitch();
  if (STYLE !== 'classic') {
    document.body.classList.add('universe');
    $('universe').hidden = false;
    actions.onDayChange = () => {refreshUniverse();syncCalendar();refreshGallery();};
    mountUniverse($('universe'), STYLE);
    mountContributions();
    setView('network');
    (window.requestIdleCallback || ((fn) => setTimeout(fn, 1500)))(loadTimeline, { timeout: 4000 });
  } else initScene();
  refresh();
  $('loading').remove();
} catch (e) {
  $('loading').textContent = 'The scene could not load. Please reopen the local preview.';
  console.error(e);
}
