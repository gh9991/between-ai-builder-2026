// Project/event/record contents and dates are read from the current history state.
const projectGroups=['home','layers','calendar','chart','settings'];
const makeButton=(label,fn)=>{const b=el('button','',label);b.onclick=fn;return b;};
function selectProject(p){
  if (p !== sel) clearEntranceLights();
  sel=p;picked=null;hover=null;pan=[0,0];Z=1;ringTurn=0;dirty=true;det();
}
function go(p,e,r){
  selectProject(p);picked={p,e,r};$('res').hidden=true;showTool('');det();
}
function refresh(n,signalBatch=false){
  const previous=g, previousCounts=count;
  setG(n);
  if (g !== previous) clearEntranceLights();
  timelineLayout = g < LAST() || !!timer;
  if(motion && g>previous && (g===previous+1 || signalBatch)) signalNewBranches(previousCounts);
  else if(g!==previous) branchCurrents.clear();
  if(!count[sel])selectProject(G[g].p);
  updateLinks();if($('q').value.trim().length>=2)searchAll();dirty=true;if(tool)renderTool();
}
// The third button of the rail replays the year: a play mark that becomes a stop mark while the replay runs.
let replaying=false; // from the click on play until the click on stop: moving the time bar pauses the replay but leaves the stop mark
function replayMark(){const b=$('tool-calendar'),on=replaying||!!timer;b.innerHTML=on?'<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="1.5"/></svg>':'<svg viewBox="0 0 24 24"><path d="M7 4.5l12.5 7.5L7 19.5z"/></svg>';b.title=on?'Stop the replay':'Replay the year';b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',String(on));if(on)$('tool-home').setAttribute('aria-pressed','false');}
function stop(){clearInterval(timer);timer=null;$('stage').classList.remove('playing');replayMark();}
function play(){
  if(timer){stop();renderTool();return;}
  if(g===LAST())refresh(0);
  $('stage').classList.add('playing');
  timer=setInterval(()=>{if(g===LAST()){replaying=false;stop();showTool('');}else refresh(g+1);},1100/speed);renderTool();replayMark();
}
function showTool(id){
  $('coverage').setAttribute('aria-expanded', String(id === 'ungrouped'));
  tool=id;for(const k of projectGroups)$('tool-'+k).setAttribute('aria-pressed',String((id||'home')===k));
  renderTool();replayMark();
}
function renderTool(){
  const panel=$('tools');panel.replaceChildren();panel.hidden=!tool;if(!tool)return;
  const names={ungrouped:'Records in no event',layers:'Grace’s projects',calendar:'Timeline',chart:'Archive statistics',settings:'Display settings'};
  panel.append(el('h2','',names[tool]));
  if (tool === 'ungrouped') {
    panel.append(el('p', '', ungroupedRecords.length + ' of ' + $('sR').textContent + ' records · ' + $('date').textContent));
    panel.append(el('p', '', 'Each of these records belongs to a project but has not been placed in any event so far.'));
    panel.append(makeButton('‹ Archive statistics', () => showTool('chart')));
    if (!ungroupedRecords.length) panel.append(el('p', '', 'All visible records belong to an event.'));
    for (const id of ungroupedRecords) {
      const record = R[id];
      const projects = D.projs.filter((project, p) => stateAt(project, count[p]).loose.includes(id));
      const details = el('details', 'ungrouped-record');
      const summary = el('summary', '', record.ti);
      details.append(summary, el('p', '', projects.map(project => project.name).join(' · ')),
        el('p', '', [id, record.t, record.k, record.f].join(' · ')),
        el('div', 'record-text', record.tx || '(no text)'));
      panel.append(details);
    }
  } else if(tool==='layers'){
    D.projs.forEach((P,p)=>{if(!count[p])return;const b=makeButton(P.name,()=>{selectProject(p);showTool('');});b.className='project-choice';b.setAttribute('aria-current',String(p===sel));panel.append(b);});
  }else if(tool==='calendar'){
    panel.append(el('p','',R[D.projs[G[g].p].steps[G[g].i].r].t+' · Grace’s archive'));
    const bar=el('input');bar.type='range';bar.min=0;bar.max=LAST();bar.value=g;bar.setAttribute('aria-label','History position');bar.onchange=()=>{stop();refresh(+bar.value);};
    panel.append(bar,makeButton(timer?'Pause':'Play',play),makeButton('Start',()=>{stop();refresh(0);}),makeButton('Latest',()=>{stop();refresh(LAST());}),makeButton(speed+'×',()=>{const run=!!timer;stop();speed=speed===1?3:speed===3?8:1;if(run)play();else renderTool();}));
  }else if(tool==='chart'){
    for(const [id,label] of [['sP','visible projects'],['sE','events'],['sR','distinct records']])panel.append(el('p','',$(id).textContent+' '+label));
    // the share of records placed in an event; the line opens the records that are in a project but in no event
    const linked=makeButton($('sC').textContent+' of records linked to events',()=>showTool('ungrouped'));
    linked.className='stat-link';linked.title='Show the records that are in no event';panel.append(linked);
    panel.append(el('p','', 'As of '+$('date').textContent));
  }else{
    panel.append(makeButton('Light pulses · '+(motion?'on':'off'),()=>{motion=!motion;branchCurrents.clear();dirty=true;renderTool();}),
      makeButton('Shared-record links · '+(linksEnabled?'on':'off'),()=>{linksEnabled=!linksEnabled;dirty=true;renderTool();}),
      makeButton('Reset zoom',()=>{Z=1;pan=[0,0];dirty=true;}));
  }
}
$('coverage').onclick = () => {
  picked = null;
  det();
  $('res').hidden = true;
  showTool(tool === 'ungrouped' ? '' : 'ungrouped');
};
for(const id of projectGroups)$('tool-'+id).onclick=()=>{
  const home=()=>{replaying=false;stop();refresh(LAST());selectProject(initialProject);showTool('');$('q').value='';search();dirty=true;};
  if(id==='home')home();
  // no panel: one click replays the year from its first record at three times the speed, the next click goes back to the opening view
  else if(id==='calendar'){if(replaying||timer)home();else{stop();showTool('');picked=null;det();speed=3;refresh(0);replaying=true;play();}}
  else showTool(tool===id?'':id);
};
function local(e){const box=cv.getBoundingClientRect();return point(e.clientX-box.left,e.clientY-box.top);}
function within(v,o){return o&&o.show&&Math.hypot((v.x-o.x)/o.r,(v.y-o.y)/(o.r*o.aspect))<1;}
function target(v){
  const o=bubbles[sel];if(within(v,o)){
    if(evRow&&v.x>=evRow.x0&&v.x<=evRow.x1&&v.y>=evRow.y0&&v.y<=evRow.y1)return {p:sel,proj:true,list:true};
    if(Math.hypot(v.x-o.core.x,v.y-o.core.y)<=o.coreRadius)return {p:sel,proj:true};
    const label=labs.find(b=>v.x>=b.x0&&v.x<=b.x1&&v.y>=b.y0&&v.y<=b.y1);
    if(label)return {p:sel,e:label.e,r:null};
    let best=null,dist=Math.max(8,o.r*.024);
    for(const n of hits){const d=Math.hypot(v.x-n.x,v.y-n.y);if(d<dist){dist=d;best=n;}}
    return best ? {p:sel,e:best.e,r:best.r} : null;
  }
  const b=bubbles.find(o=>within(v,o));return b?{p:b.p}:null;
}
function updateCursor(v){
  const hit=target(v);
  cv.style.cursor=hit?'pointer':within(v,bubbles[sel])?'grab':'default';
  cv.title=hit?(hit.list?'Show this project’s events':hit.r?R[hit.r].ti:hit.e?stateAt(D.projs[hit.p],count[hit.p]).names[hit.e]:D.projs[hit.p].name):'';
}
cv.onpointerdown=e=>{
  if(e.button!==0 || !e.isPrimary)return;
  moved=false;
  const v=local(e);
  if(!within(v,bubbles[sel]))return;
  drag={id:e.pointerId,v,pan:pan.slice()};
  cv.setPointerCapture(e.pointerId);
};
cv.onpointermove=e=>{
  const v=local(e);
  if(drag){
    if(drag.id!==e.pointerId)return;
    const dx=v.x-drag.v.x,dy=v.y-drag.v.y;
    if(!moved && Math.hypot(dx,dy)<=4)return;
    moved=true;
    pan=[drag.pan[0]+dx,drag.pan[1]+dy];
    cv.style.cursor='grabbing';cv.title='';dirty=true;
    return;
  }
  updateCursor(v);
};
cv.onpointerup=cv.onpointercancel=cv.onlostpointercapture=e=>{
  if(drag?.id!==e.pointerId)return;
  drag=null;
  updateCursor(local(e));
};
cv.onclick=e=>{
  if(moved){moved=false;return;}const t=target(local(e));
  showTool('');$('res').hidden=true;
  if(!t){picked=null;det();return;}
  if(t.p!==sel){selectProject(t.p);return;}
  picked=t;det();dirty=true;
};
// The ring of side bubbles turns one project at a time.
$('ringPrev').onclick=()=>{ringTurn--;dirty=true;};$('ringNext').onclick=()=>{ringTurn++;dirty=true;};
cv.addEventListener('wheel',e=>{
  const v=local(e),o=bubbles[sel];
  if(!within(v,o))return; // outside the centre bubble the wheel does nothing: the ring of side bubbles is turned with the two buttons under the tool rail
  e.preventDefault();
  const z=Math.min(4,Math.max(1,Z*Math.exp(-e.deltaY*.0016))),ratio=z/Z;
  pan=[pan[0]+(v.x-o.core.x)*(1-ratio),pan[1]+(v.y-o.core.y)*(1-ratio)];Z=z;dirty=true;
},{passive:false});
function searchAll(){
  search();const q=$('q').value.trim().toLowerCase(),out=$('res');if(q.length<2)return;
  D.projs.forEach((P,p)=>{if(count[p]&&P.name.toLowerCase().includes(q)){const b=makeButton('Project · '+P.name,()=>{selectProject(p);picked={p,proj:true};det();out.hidden=true;});b.className='hit';out.prepend(b);}});dirty=true;
}
$('q').oninput=()=>{showTool('');$('res').scrollTop=0;searchAll();};
const tl=$('tl');tl.tabIndex=0;tl.setAttribute('role','button');tl.setAttribute('aria-label','Open or scrub the archive timeline');
function scrub(e){const b=$('bars').getBoundingClientRect(),t=T0+Math.max(0,Math.min(1,(e.clientX-b.left)/b.width))*(T1-T0);let i=0;while(i<LAST()&&G[i+1].t<=t)i++;stop();refresh(i);}
tl.onpointerdown=e=>{tl.setPointerCapture(e.pointerId);scrub(e);};tl.onpointermove=e=>{if(tl.hasPointerCapture(e.pointerId))scrub(e);};
tl.onkeydown=e=>{if(e.key==='Enter')showTool('calendar');};
addEventListener('keydown',e=>{
  if(document.querySelector('.okf-space[open]'))return;
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();$('q').focus();$('q').select();return;}
  if(e.key==='Escape'){picked=null;det();showTool('');$('q').value='';$('q').blur();search();dirty=true;return;}
  if(/INPUT|BUTTON/.test(e.target.tagName))return;
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();stop();refresh(g+(e.key==='ArrowRight'?1:-1));}
  if(e.key===' '){e.preventDefault();play();}
});
const initialProject=Math.max(0,D.projs.findIndex(p=>p.name==='Northgate Tower'));   // the project the map opens on
sel=initialProject;refresh(LAST());requestAnimationFrame(frame);
