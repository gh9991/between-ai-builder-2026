// "New record arrives" demo: one new record carried through Grace's memory, step by step.
// Data: increment-data.js (INC). The record is put into the archive by increment-merge.js when ?demo=inc.
(function(){
const stage=$('stage');
const startBtn=el('button','inc-start');startBtn.type='button';startBtn.append(el('i'),'New record arrives');startBtn.title='Show what one new record changes in Grace’s memory';
stage.append(startBtn);
const P=INC.projects,idx=n=>D.projs.findIndex(x=>x.name===n);
const gPre=G.length-1-P.length;                         // the last step before the new record
const evCount=P.reduce((n,p)=>n+p.events.length,0),pages=[].concat(...P.map(p=>p.events.filter(e=>e.page).map(e=>({p,e}))));
const secs=INC.step1.seconds+P.reduce((n,p)=>n+p.seconds+p.story.seconds+p.events.reduce((m,e)=>m+(e.page?e.page.seconds:0),0),0);
const sec=s=>Math.round(s)+' s',plural=(n,w)=>n+' '+w+(n===1?'':'s');
let step=0;const rings=[];

// one line of a before/after comparison: kept, added, removed, or reworded with the changed words marked
function diffLine([t,s],mono){
  const d=el('div','inc-line'+(mono?' mono':'')+(t==='+'?' add':t==='-'?' del':t==='~'?' chg':''));
  if(t==='~')s.forEach(([o,x])=>d.append(o===' '?x:el(o==='+'?'ins':'del','',x)));else d.textContent=s;
  return d}
function diffKey(){const key=el('div','inc-key');[['#2bd17e','added'],['#ff5d5d','removed']].forEach(([c,t])=>{const a=el('span');a.append(el('i'),t);a.firstChild.style.background=c;key.append(a)});return key}
function showPage(title,kind,pg){
  const d=el('dialog','inc-page'),top=el('div','top'),cnt=el('div','cnt'),x=el('button','x','✕');
  x.setAttribute('aria-label','Close');x.onclick=()=>d.close();
  const sw=el('div','sw');let view='diff';
  const draw=()=>{cnt.replaceChildren();[...sw.children].forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.v===view)));
    if(view==='changes'){const ul=el('ul','inc-ch');pg.changes.forEach(c=>{const li=el('li','',c.change);li.append(' ',el('span','rt','['+c.rests_on.join(', ')+']'));ul.append(li)});cnt.append(ul)}
    else if(view==='now'){const w=el('div','wk');w.append(wiki(pg.md,()=>{},()=>false));cnt.append(w)}
    else{cnt.append(diffKey());pg.diff.forEach(x=>cnt.append(diffLine(x)))}};
  [['diff','Page, changes marked'],['changes','List of changes ('+pg.changes.length+')'],['now','Page now']].forEach(([v,t])=>{const b=el('button','',t);b.dataset.v=v;b.onclick=()=>{view=v;draw()};sw.append(b)});
  top.append(x,el('p','lab',kind+' · updated as of '+pg.as_of+' · '+sec(pg.seconds)),el('h2','',title),sw);
  d.append(top,cnt);document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});draw();d.showModal();
}
function showFile(f){
  const d=el('dialog','inc-page'),top=el('div','top'),cnt=el('div','cnt'),x=el('button','x','✕');
  x.setAttribute('aria-label','Close');x.onclick=()=>d.close();
  top.append(x,el('p','lab','OKF file · '+f.added+' lines added, '+f.removed+' removed'),el('h2','','grace-memory/'+f.path));
  cnt.append(diffKey());f.diff.forEach(x=>cnt.append(diffLine(x,true)));
  d.append(top,cnt);document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();
}
const changes=(pg,n)=>{const ul=el('ul','inc-ch');pg.changes.slice(0,n).forEach(c=>ul.append(el('li','',c.change)));return ul};
function card(p,right){const c=el('div','inc-card'),h=el('h3'),b=el('button','',p.name);   // no card is marked: the list is of all the projects the record belongs to
  b.onclick=()=>{selectProject(idx(p.name));render()};h.append(b,el('span','',right));c.append(h);return c}

const steps=[
 {title:'A new record arrives',at:gPre,body(B){
   B.append(el('p','','Grace’s memory holds one year of work, up to 30 September 2026. On Friday 2 October she sends her weekly report to her manager.'),
     el('p','rt',INC.rec.t+' · weekly report · '+INC.rec.f+' → '+INC.rec.o.join(', ')),el('div','inc-rec',INC.rec.tx))}},
 {title:'Which projects is it about?',at:G.length-1,ring:true,body(B){
   B.append(el('p','','Gemini 4 Hydrogen reads the record together with what Grace and Dian last exchanged, what Grace last did, and the names of the practice’s '+INC.step1.projects_in_list+' projects. It answers in '+sec(INC.step1.seconds)+'.'));
   P.forEach(p=>B.append(card(p,'')))}},
 {title:'Which events does it carry on?',at:G.length-1,ring:true,body(B){
   B.append(el('p','','Each project already has its events. For each project the model decides which of them the new record carries on, or whether it starts a new one.'));
   P.forEach(p=>{const c=card(p,plural(p.events.length,'event')+' of '+p.events_total+' · '+sec(p.seconds));
     p.events.forEach(e=>{const r=el('div','inc-ev');r.append(el('div','nm',e.name),el('div','rt',(e.new?'New event':'Carries on')+' · now '+plural(e.records,'record')));c.append(r)});B.append(c)});
   B.append(el('p','note','No new event was needed: all '+evCount+' are events that were already under way.'))}},
 {title:'Event pages are updated',at:G.length-1,ring:true,body(B){
   B.append(el('p','','Each event with a written page gets that page updated. Two models, Gemini 4 Hydrogen and Opus 5.5, are each given the page as it stands and the new record, and update it separately. A merge step then checks the two versions against the records and writes the final page.'));
   P.forEach(p=>{const c=card(p,plural(p.events.filter(e=>e.page).length,'page'));
     p.events.forEach(e=>{const r=el('div','inc-ev');r.append(el('div','nm',e.name));
       if(e.page){r.append(el('div','rt',plural(e.page.changes.length,'change')+' · '+sec(e.page.seconds)),changes(e.page,2));const b=el('button','inc-link','See the page, before and after');b.onclick=()=>showPage(e.name,p.name+' · event page',e.page);r.append(b)}
       else r.append(el('div','rt','No page yet: this event has only just reached '+e.records+' records.'));c.append(r)});B.append(c)})}},
 {title:'Project stories are updated',at:G.length-1,ring:true,body(B){
   B.append(el('p','','Last, each project’s story is updated in the same way, from its updated event pages. Open points that the report answers are closed, and new ones are added.'));
   P.forEach(p=>{const c=card(p,plural(p.story.changes.length,'change')+' · '+sec(p.story.seconds));c.append(changes(p.story,3));
     const b=el('button','inc-link','See the story, before and after');b.onclick=()=>showPage(p.name,'Project story',p.story);c.append(b);B.append(c)})}},
 {title:'The files are rewritten',at:G.length-1,ring:true,body(B){
   const F=INC.okf.files,by=k=>F.filter(f=>f.kind===k);
   B.append(el('p','','The memory is stored as plain files in Google’s Open Knowledge Format (OKF). '+F.length+' of its '+INC.okf.total+' files are rewritten; the other '+(INC.okf.total-F.length)+' are untouched. The folder still passes the OKF v0.3 check with no errors.'));
   [['events','Event files'],['projects','Project files'],['people','People files'],['log','Log']].forEach(([k,t])=>{const fs=by(k);if(!fs.length)return;
     const c=el('div','inc-card'),h=el('h3');h.append(el('span','',''),el('span','',plural(fs.length,'file')));h.firstChild.textContent=t;h.firstChild.style.cssText='font-weight:600;font-size:13.5px;color:#dfe9fb';c.append(h);
     fs.forEach(f=>{const r=el('div','inc-ev'),b=el('button','inc-file',f.path);b.onclick=()=>showFile(f);r.append(b,el('div','rt','+'+f.added+' / −'+f.removed+' lines'));c.append(r)});B.append(c)});
   B.append(el('p','lab','New lines in log.md'));const ul=el('ul','inc-ch');INC.okf.log.forEach(x=>ul.append(el('li','',x)));B.append(ul)}},
 {title:'What one record changed',at:G.length-1,ring:true,body(B){
   const g=el('div','inc-sum');[[1,'new record'],[P.length,'projects it belongs to'],[evCount,'events it carries on'],[pages.length,'event pages updated'],[P.length,'project stories updated'],[INC.okf.files.length,'OKF files rewritten']].forEach(([n,t])=>g.append(el('b','',n),el('span','',t)));
   B.append(g,el('p','',(1+P.length+3*pages.length+4*P.length)+' model calls, about '+Math.round(secs/60)+' minutes of model time added up. Each page was updated by two models separately and then merged against the records, and every statement names the record it rests on.'),
     el('p','','The map now shows the memory as of 2 October. Click a project’s core to read its updated story.'))}}];

const panel=el('aside','inc-panel'),head=el('div','inc-head'),body=el('div','inc-body'),foot=el('div','inc-foot');
panel.setAttribute('aria-label','New record demo');panel.append(head,body,foot);panel.hidden=true;stage.append(panel);
function render(){
  const s=steps[step];
  head.replaceChildren(el('p','lab','New record · step '+(step+1)+' of '+steps.length),el('h2','',s.title));
  const dots=el('div','inc-dots');steps.forEach((t,i)=>{const b=el('button',i<step?'done':i===step?'now':'');b.title=t.title;b.setAttribute('aria-label','Step '+(i+1)+': '+t.title);b.onclick=()=>goStep(i);dots.append(b)});head.append(dots);
  body.replaceChildren();s.body(body);
  const back=el('button','','Back'),next=el('button','next',step===steps.length-1?'Close demo':'Next'),exit=el('button','','Exit');
  back.disabled=!step;back.onclick=()=>goStep(step-1);next.onclick=()=>step===steps.length-1?leave():goStep(step+1);exit.onclick=leave;
  foot.replaceChildren(back,exit,next);
}
function goStep(i){
  step=Math.max(0,Math.min(steps.length-1,i));const s=steps[step];
  stop();picked=null;$('res').hidden=true;showTool('');
  if(g!==s.at)refresh(s.at,step===1);
  det();render();body.scrollTop=0;
}
// the demo opens and closes in place: no reload
function enter(){if(INC_ON)return;incSet(true);startBtn.hidden=true;panel.hidden=false;selectProject(idx('Northgate Tower'));goStep(0)}
function leave(){if(!INC_ON)return;stop();incSet(false);panel.hidden=true;startBtn.hidden=false;picked=null;refresh(LAST());det();$('tool-home').click()}
startBtn.onclick=enter;window.incLeave=leave;
// gold rings on the bubbles of the projects the record went to
P.forEach(()=>{const r=el('div','inc-ring');r.hidden=true;stage.append(r);rings.push(r)});
(function tick(){
  const on=INC_ON&&!!steps[step].ring;
  P.forEach((p,i)=>{const o=bubbles[idx(p.name)],r=rings[i];
    if(!on||!o||!o.show){r.hidden=true;return}
    r.hidden=false;r.style.left=(o.x-o.r)+'px';r.style.top=(o.y-o.r*o.aspect)+'px';r.style.width=2*o.r+'px';r.style.height=2*o.r*o.aspect+'px'});
  requestAnimationFrame(tick)})();
if(new URLSearchParams(location.search).get('demo')==='inc')enter();
})();
