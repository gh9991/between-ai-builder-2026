const R=D.recs, DAY=864e5, TAU=Math.PI*2;
const $=id=>document.getElementById(id),ms=t=>+new Date(t.replace(' ','T')+':00Z');
function rng(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function apply(s,names,mem,loose){
  for(const e in s.create){names[e]=s.create[e];mem[e]=mem[e]||[]}
  for(const e of s.to)mem[e].push(s.r);
  for(const e in s.extra)for(const r of s.extra[e]){mem[e].push(r);const j=loose.indexOf(r);if(j>=0)loose.splice(j,1)}
  if(!s.to.length)loose.push(s.r);
  for(const e in s.rename)names[e]=s.rename[e][1];
}
function stateAt(P,n){if(P.cache&&P.cache.n===n)return P.cache;const names={},mem={},loose=[];for(let i=0;i<n;i++)apply(P.steps[i],names,mem,loose);return P.cache={n,names,mem,loose}}
const key=(e,r)=>e+'|'+r;
function build(P){
  const res=k=>{while(P.alias[k])k=P.alias[k];return k};P.res=res;P.alias={};
  const tied={},created={},T=r=>ms(R[r].t),N={},kids={soma:[]},birth={};
  {const names={},mem={},loose=[],seen={};P.steps.forEach((s,i)=>{apply(s,names,mem,loose);for(const e in mem)for(const r of mem[e]){const k=key(e,r);if(!(k in seen)){seen[k]=1;birth[k]=i}}
    tied[s.r]=s.tied.map(t=>t.id);for(const e in s.create)created[e]=i});P.fin={names,mem}}
  const order=P.lanes.slice().sort((a,b)=>created[a]-created[b]);
  for(const e of order){
    const rs=P.fin.mem[e].slice().sort((a,b)=>T(a)-T(b)),trunk=[];
    rs.forEach((r,j)=>{
      const k=key(e,r);let par;
      const c=(tied[r]||[]).filter(x=>{const q=rs.indexOf(x);return q>-1&&q<j}).sort((a,b)=>T(b)-T(a))[0];
      if(c)par=key(e,c);
      else if(!trunk.length){
        const e2=order.find(o=>o!==e&&created[o]<created[e]&&P.fin.mem[o].includes(r));
        if(e2){P.alias[k]=res(key(e2,r));trunk.push(k);return}
        par='soma';
      }else par=trunk[trunk.length-1];
      if(!c)trunk.push(k);
      par=par==='soma'?par:res(par);N[k]={k,e,r,par,birth:birth[k],lane:P.lanes.indexOf(e)};(kids[par]=kids[par]||[]).push(k);
    });
  }
  P.N=N;
  P.kids=kids;
}
D.projs.forEach(build);
// one time line for all projects
const G=[];D.projs.forEach((P,p)=>P.steps.forEach((s,i)=>G.push({p,i,t:ms(R[s.r].t)})));G.sort((a,b)=>a.t-b.t||a.p-b.p||a.i-b.i);
// the last step the map goes to: the new record's steps (the last ones) only once its demo is opened
const LAST=()=>G.length-1-(INC_ON?0:INC.projects.length);
const allSteps=P=>P.steps.length-(!INC_ON&&INC.projects.some(x=>x.name===P.name)?1:0),finLen=(P,e)=>P.fin.mem[e].filter(r=>INC_ON||r!==INC.id).length;
const share={};{const where={};D.projs.forEach((P,p)=>P.steps.forEach(s=>(where[s.r]=where[s.r]||[]).push(p)));for(const r in where)if(where[r].length>1)for(let a=0;a<where[r].length;a++)for(let b=a+1;b<where[r].length;b++){const k=where[r][a]+'-'+where[r][b];(share[k]=share[k]||[]).push(r)}}
let g=0,sel=0,timer=null,speed=1,count=D.projs.map(()=>0),hits=[],labs=[],hover=null,picked=null,Z=1,pan=[0,0],drag=null,moved=false,found=new Set,foundN=[];
const cv=$('cv'),cx=cv.getContext('2d');let W=0,H=0,dpr=1;
const WK=7*DAY,T0=G[0].t,T1=G[LAST()].t,NW=Math.floor((T1-T0)/WK)+1;
{const c=Array(NW).fill(0);Object.values(R).forEach(r=>ms(r.t)<=T1&&c[Math.floor((ms(r.t)-T0)/WK)]++);const m=Math.max(...c),B=$('bars');c.forEach(n=>{const i=document.createElement('i');i.style.height=Math.max(8,n/m*100)+'%';B.append(i)})}
function setG(n){
  g=Math.max(0,Math.min(LAST(),n));
  count=D.projs.map(()=>0);
  for(let i=0;i<=g;i++)count[G[i].p]=G[i].i+1;
  ui();
}
const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
let ungroupedRecords = [];
function ui(){
  const cur=G[g],P=D.projs[cur.p],s=P.steps[cur.i],r=R[s.r],st=stateAt(P,cur.i+1),I=$('inc');I.textContent='';
  I.append(el('span','dot'),el('span','lab','Incoming'),el('span','rt',P.name+' · '+r.t+' · '+r.k+' · '+r.f),el('span','ti',r.ti));
  s.to.forEach(e=>{const nw=s.create[e]!==undefined,c=el('span','chip'+(nw?' nw':''));c.append(el('b','',nw?'Starts: ':'Carries on: '),document.createTextNode(st.names[e]));I.append(c)});
  if(!s.to.length)I.append(el('span','chip no','In no event so far'));
  for(const e in s.rename){const c=el('span','chip nw');c.append(el('b','','Renamed: '),document.createTextNode(s.rename[e][1]));I.append(c)}
  $('date').textContent=r.t.slice(0,10);
  let ev=0,rc=new Set,inE=new Set,pr=0;D.projs.forEach((Q,p)=>{if(!count[p])return;pr++;const q=stateAt(Q,count[p]);for(const e in q.mem){if(q.mem[e].length)ev++;q.mem[e].forEach(x=>{rc.add(x);inE.add(x)})}q.loose.forEach(x=>rc.add(x))});
  ungroupedRecords = [...rc].filter(id => !inE.has(id))
    .sort((a, b) => R[b].t.localeCompare(R[a].t) || a.localeCompare(b));
  det();
  $('sP').textContent=pr;$('sE').textContent=ev;$('sR').textContent=rc.size;$('sC').textContent=Math.round(inE.size/rc.size*100)+'%';
  const w=Math.floor((cur.t-T0)/WK);[...$('bars').children].forEach((b,i)=>b.classList.toggle('on',i<=w));
}
const PAGE_MIN=5; // an event gets a written page from this many records on (user, 2026-11-27)
// record ids a page cites: the ones in square brackets after its statements
function pageIds(pg){return pg.ids||(pg.ids=[...new Set([].concat(...(pg.md.match(/\[[RC]-[A-Za-z0-9-]+(?:, ?[RC]-[A-Za-z0-9-]+)*\]/g)||[]).map(t=>t.slice(1,-1).split(/, ?/))))].filter(i=>R[i]))}
// An event's wiki page (markdown written by the model) as DOM; every cited record id becomes a button that opens the record.
function wiki(md,open,ok,ev){const f=document.createDocumentFragment();let list=null,table=null,started=false; // started: something has been shown; a heading before that is the page's own title and is left out
  const inline=(s,box)=>s.split(/(\[(?:W\d+|[RC]-[A-Za-z0-9-]+)(?:, ?(?:W\d+|[RC]-[A-Za-z0-9-]+))*\]|\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*)/).forEach(t=>{if(!t)return;
    if(/^\[(?:W\d|[RC]-)/.test(t)){const w=el('span','refs');t.slice(1,-1).split(/, ?/).forEach(id=>{if(/^W\d+$/.test(id)){const nm=ev&&ev.name(id);if(nm){const b=el('button','ref ev',id);b.title=nm;b.onclick=()=>ev.open(id);w.append(b)}else w.append(el('span','ref off',id))}else if(R[id]&&ok(id)){const b=el('button','ref',id);b.title=R[id].t.slice(0,10)+' · '+R[id].k+' · '+R[id].ti;b.onclick=()=>open(id);w.append(b)}else w.append(el('span','ref off',id))});box.append(w)}
    else if(t.startsWith('**'))box.append(el('b','',t.slice(2,-2)));
    else if(t[0]==='`')box.append(el('code','',t.slice(1,-1)));
    else if(t[0]==='*'&&t.length>2)box.append(el('i','',t.slice(1,-1)));
    else box.append(t)});
  md.split('\n').forEach(l=>{const s=l.trim();let m;
    if(!s.startsWith('|'))table=null;
    if(!s){list=null;return}
    if(!/^#{1,4} /.test(l))started=true;
    if(s.startsWith('|')){const cells=s.replace(/^\||\|$/g,'').split('|').map(x=>x.trim());
      if(cells.every(x=>/^:?-+:?$/.test(x)))return;
      if(!table){const w=el('div','wk-tw');table=el('table','wk-t');w.append(table);f.append(w);list=null}
      // in a table: a cell that holds only record ids gets them as buttons; dates and other short cells stay on one line
      const tr=el('tr');cells.forEach(x=>{const c=el(table.rows.length?'td':'th');
        if(/^[RC]-[A-Za-z0-9-]+(?:, ?[RC]-[A-Za-z0-9-]+)*$/.test(x))x='['+x+']';
        else if(x.length<=12||/^\d{4}-\d{2}-\d{2}/.test(x)&&x.length<=24)c.className='nb';
        inline(x,c);tr.append(c)});table.append(tr);return}
    if(/^(-{3,}|\*{3,})$/.test(s)){list=null;f.append(el('hr','wk-hr'));return}
    if(m=l.match(/^(#{1,4}) (.*)/)){list=null;const top=!started;started=true;if(m[1].length>1&&!top){const h=el('p','lab wk-h'+(m[1].length>2?' wk-h3':''));inline(m[2],h);f.append(h)}return}
    if(m=l.match(/^(\s*)(?:[-*]|(\d+)\.) (.*)/)){const tag=m[2]?'ol':'ul';
      if(!list||list.tagName.toLowerCase()!==tag&&!m[1].length){list=el(tag,'wk-ul');f.append(list)}
      const li=el('li',m[1].length>1?'wk-sub':'');inline(m[3],li);list.append(li);return}
    list=null;const q=el('p','wk-p');inline(l,q);f.append(q)});
  return f}
// ---- OKF: the same page as the file it is stored as (frontmatter + body). D.okf holds the year-end files. ----
const slugOf=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
function okfSwitch(on,first,set){const w=el('div','sw');[[first,false],['OKF',true]].forEach(([t,v])=>{const b=el('button',v?'okf':'',t);b.setAttribute('aria-pressed',String(!!on===v));b.onclick=()=>set(v);w.append(b)});return w}
function openOkfSpace(path,trigger){
  stop();
  const url=new URL('okf-space.html?v=merge2',location.href);
  url.searchParams.set('view','space');
  url.searchParams.set('file','/'+path);
  if(g<LAST()){
    // Only completed project / event files are available in historical map snapshots.
    const visibleFiles=new URLSearchParams();
    D.projs.forEach((project,index)=>{
      const prefix=slugOf(project.name);
      const add=key=>{if(D.okf[key])visibleFiles.append('files','/'+key)};
      if(count[index]===allSteps(project))add('projects/'+prefix+'.md');
      const state=stateAt(project,count[index]);
      for(const [event,records] of Object.entries(state.mem)){
        if(records.length&&records.length===finLen(project,event))add('events/'+prefix+'-'+event.toLowerCase()+'.md');
      }
    });
    url.hash=visibleFiles.toString();
  }
  const dialog=el('dialog','okf-space'),bar=el('div','okf-space-bar'),back=el('button','','← Back to neural map');
  dialog.setAttribute('aria-label','OKF information space');
  const frame=el('iframe');frame.title='OKF file relationships';frame.src=url.href;
  const close=()=>dialog.close();
  back.onclick=close;bar.append(back);dialog.append(bar,frame);document.body.append(dialog);
  frame.onload=()=>frame.contentWindow.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();close()}});
  dialog.addEventListener('close',()=>{dialog.remove();trigger.focus()},{once:true});
  dialog.showModal();back.focus();
}
function okfView(text,path){const box=el('div','okfv'),pre=el('pre','src'),m=text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  const fileBar=el('div','okf-file-bar'),open=el('button','okf-space-trigger','Open OKF space ↗');
  open.type='button';open.setAttribute('aria-haspopup','dialog');open.onclick=()=>openOkfSpace(path,open);
  fileBar.append(el('div','okfp','grace-memory/'+path),open);box.append(fileBar);
  if(m){const f=el('span','fmbox');f.append(el('span','d','---\n'));m[1].split('\n').forEach(l=>{const k=l.match(/^(\s*-?\s*)([A-Za-z_-]+)(:)(.*)$/);
      if(k){f.append(k[1],el('span','k',k[2]),el('span','d',':'),el('span',k[2]==='type'?'ty':'fm',k[4]+'\n'))}else f.append(el('span','fm',l+'\n'))});
    f.append(el('span','d','---'));pre.append(f,'\n')}
  (m?m[2]:text).split(/(\[\^[a-z0-9-]+\])/).forEach(x=>{if(/^\[\^/.test(x))pre.append(el('span','fn',x));else x.split(/(^#{1,4} .*$)/m).forEach(y=>pre.append(/^#{1,4} /.test(y)?el('span','h',y):y))});
  box.append(pre);return box}
function det(){
  dirty=true;
  const B=$('det');
  if(picked&&picked.proj&&!count[picked.p])picked=null;
  if(picked&&!picked.proj){const P=D.projs[picked.p],st=stateAt(P,count[picked.p]);if(picked.e?!(st.mem[picked.e]||[]).length:!st.loose.includes(picked.r))picked=null}
  $('stage').classList.toggle('hasdet',!!picked);
  if(!picked){B.hidden=true;return}
  if(picked.proj){const p=picked.p,P=D.projs[p],st=stateAt(P,count[p]),nowT=G[g].t;B.hidden=false;B.textContent='';
    const x=el('button','x','✕');x.setAttribute('aria-label','Close');x.onclick=()=>{picked=null;det()};
    const evs=Object.keys(st.mem).filter(e=>st.mem[e].length).map(e=>{const ts=st.mem[e].map(r=>R[r].t).sort();return{e,n:ts.length,first:ts[0],last:ts[ts.length-1]}}).sort((a,b)=>a.last<b.last?1:-1);
    const rc=new Set([].concat(...Object.values(st.mem),st.loose)).size,hd=el('div','hd');B.append(hd);
    hd.append(x,el('p','lab detail-type','Project'),el('h2','',P.name),el('div','rt',evs.length+' event'+(evs.length===1?'':'s')+' · '+rc+' record'+(rc===1?'':'s')+' · up to '+$('date').textContent+' · latest first'));
    const okP=D.okf&&D.okf['projects/'+slugOf(P.name)+'.md'],whole=count[p]===allSteps(P); // the file is the year-end state: offered only when all of the project's records have arrived
    const ps=whole&&(D.projStories||{})[P.name],view=picked.view||(picked.list||!ps?'events':'story'); // the core opens the story; the card's Events line opens the list
    const tabs=[['story','Story',!!ps],['events','Events',true],['okf','OKF',!!(okP&&whole)]].filter(t=>t[2]);
    if(tabs.length>1){const w=el('div','sw');tabs.forEach(([k,t])=>{const bt=el('button',k==='okf'?'okf':'',t);bt.setAttribute('aria-pressed',String(view===k));bt.onclick=()=>{picked={p,proj:true,view:k};det()};w.append(bt)});hd.append(w)}
    if(view==='okf'&&okP&&whole){B.append(okfView(okP,'projects/'+slugOf(P.name)+'.md'));B.scrollTop=0;return}
    if(view==='story'&&ps){const where=id=>Object.keys(st.mem).find(e=>st.mem[e].includes(id))||null,body=el('div','wk');
      body.append(wiki(ps.md,id=>{picked={p,e:where(id),r:id};det()},id=>!!where(id)||st.loose.includes(id),{name:e=>st.mem[e]&&st.mem[e].length?st.names[e]:'',open:e=>{picked={p,e,r:null};det()}}));
      B.append(body);B.scrollTop=0;return}
    const sts=((D.stages||{})[P.name]||[]).filter(s=>s.start<=$('date').textContent);
    if(sts.length){B.append(el('p','lab sec','Stages'));sts.forEach((s,i)=>{const b=el('div','row stg'+(i===sts.length-1?' now':''));b.append(el('div','rt','since '+s.start+(i===sts.length-1?' · current':'')),el('div','ti',s.name));B.append(b)});B.append(el('p','lab sec','Events'))}
    evs.forEach(v=>{const b=el('button','row');b.append(el('div','rt',v.n+' record'+(v.n>1?'s':'')+' · '+v.first.slice(0,10)+' → '+v.last.slice(0,10)+' · '+(nowT-ms(v.last)>28*DAY?'Quiet':'Active')),el('div','ti',st.names[v.e]));b.onclick=()=>{picked={p,e:v.e,r:null};det()};B.append(b)});
    if(st.loose.length){const l=el('p','lab','In no event so far');l.style.marginTop='14px';B.append(l);
      st.loose.slice().sort((a,b)=>R[a].t<R[b].t?1:-1).forEach(r=>{const b=el('button','row');b.append(el('div','rt',R[r].t+' · '+R[r].k+' · '+R[r].f),el('div','ti',R[r].ti));b.onclick=()=>{picked={p,e:null,r};det()};B.append(b)})}
    B.scrollTop=0;return}
  const keep=B.scrollTop,P=D.projs[picked.p],st=stateAt(P,count[picked.p]),rs=(picked.e?st.mem[picked.e].slice():[picked.r]).sort((a,b)=>ms(R[b].t)-ms(R[a].t));
  B.hidden=false;B.textContent='';
  const x=el('button','x','✕');x.setAttribute('aria-label','Close');x.onclick=()=>{picked=null;det()};
  const pg=picked.e&&D.pages&&(D.pages[P.name]||{})[picked.e],pgOk=!!pg&&pageIds(pg).every(i=>st.mem[picked.e].includes(i));
  const okPath=picked.e?'events/'+slugOf(P.name)+'-'+picked.e.toLowerCase()+'.md':'',okE=picked.e&&D.okf&&D.okf[okPath],fullE=!!okE&&st.mem[picked.e].length===finLen(P,picked.e);
  const addSw=(hd,first)=>{if(fullE)hd.append(okfSwitch(picked.okf,first,v=>{picked={p:picked.p,e:picked.e,r:null,okf:v,pageSeen:false};det()}))};
  if(picked.e&&!picked.r&&!picked.list&&picked.okf&&fullE){
    const hd=el('div','hd'),lb=el('p','lab',P.name+' · ');lb.append(el('span','detail-type','Event'));B.append(hd);
    hd.append(x,lb,el('h2','',st.names[picked.e]),el('div','rt','Open Knowledge Format v0.3 · the file this page is stored as'));addSw(hd,rs.length<PAGE_MIN?'Records':'Page');
    B.append(okfView(okE,okPath));B.scrollTop=picked.pageSeen?keep:0;picked.pageSeen=true;return}
  // an event with fewer than PAGE_MIN records has no page: its records are shown in full, oldest first
  if(picked.e&&!picked.r&&!picked.list&&rs.length<PAGE_MIN){
    const hd=el('div','hd'),lb=el('p','lab',P.name+' · ');lb.append(el('span','detail-type','Event'));B.append(hd);
    hd.append(x,lb,el('h2','',st.names[picked.e]),el('div','rt',rs.length+' record'+(rs.length>1?'s':'')+' · '+R[rs[rs.length-1]].t.slice(0,10)+' → '+R[rs[0]].t.slice(0,10)+' · in full, oldest first'));
    addSw(hd,'Records');
    rs.slice().reverse().forEach(id=>{const r=R[id],b=el('div','row full');
      b.append(el('div','rt',r.t+' · '+r.k+' · '+r.f+(r.o.length?' → '+r.o.slice(0,3).join(', ')+(r.o.length>3?' +'+(r.o.length-3):''):'')),el('div','ti',r.ti),el('div','tx',r.tx||'(no text)'));
      for(const e2 in st.mem)if(e2!==picked.e&&st.mem[e2].includes(id)){const al=el('button','also','Also in: '+st.names[e2]);al.onclick=()=>{picked={p:picked.p,e:e2,r:id};det()};b.append(al)}
      B.append(b)});
    B.scrollTop=picked.pageSeen?keep:0;picked.pageSeen=true;return}
  if(pgOk&&!picked.r&&!picked.list){
    const hd=el('div','hd'),lb=el('p','lab',P.name+' · ');lb.append(el('span','detail-type','Event'));B.append(hd);
    hd.append(x,lb,el('h2','',st.names[picked.e]),el('div','rt','Event page · as of '+pg.as_of+' · '+rs.length+' records'));
    addSw(hd,'Page');
    const body=el('div','wk');body.append(wiki(pg.md,id=>{picked={p:picked.p,e:picked.e,r:id};det()},id=>st.mem[picked.e].includes(id)));B.append(body);
    const all=el('button','also','All '+rs.length+' records');all.onclick=()=>{picked={p:picked.p,e:picked.e,r:null,list:true};det()};B.append(all);
    B.scrollTop=picked.pageSeen?keep:0;picked.pageSeen=true;return}
  const quiet=G[g].t-ms(R[rs[0]].t)>28*DAY;
  const label = el('p', 'lab', P.name + ' · ');
  label.append(picked.e ? el('span', 'detail-type', 'Event') : 'Record');
  const hd=el('div','hd');B.append(hd);hd.append(x,label,el('h2','',picked.e?st.names[picked.e]:'In no event so far'),
    el('div','rt',rs.length+' record'+(rs.length>1?'s':'')+' · '+R[rs[rs.length-1]].t.slice(0,10)+' → '+R[rs[0]].t.slice(0,10)+' · newest first'+(picked.e?' · '+(quiet?'Quiet':'Active'):'')));
  if(pgOk){const bk=el('button','also','← Event page');bk.onclick=()=>{picked={p:picked.p,e:picked.e,r:null};det()};hd.append(bk)}
  rs.forEach(id=>{const r=R[id],on=id===picked.r,b=el('div','row'+(on?' on':''));b.setAttribute('role','button');b.tabIndex=0;
    b.append(el('div','rt',r.t+' · '+r.k+' · '+r.f+(r.o.length?' → '+r.o.slice(0,3).join(', ')+(r.o.length>3?' +'+(r.o.length-3):''):'')),el('div','ti',r.ti));
    if(on){const tx=el('div','tx',r.tx||'(no text)');tx.onclick=e=>e.stopPropagation();b.append(tx);
      for(const e2 in st.mem)if(e2!==picked.e&&st.mem[e2].includes(id)){const a=el('button','also','Also in: '+st.names[e2]);a.onclick=e=>{e.stopPropagation();picked={p:picked.p,e:e2,r:id};det()};b.append(a)}}
    b.onclick=()=>{picked={p:picked.p,e:picked.e,r:on?null:id,list:picked.list};det()};b.onkeydown=e=>{if(e.key==='Enter')b.onclick()};B.append(b)});
  const pad=el('div');pad.style.height=B.clientHeight+'px';B.append(pad);
  const o=B.querySelector('.row.on');B.scrollTop=o?o.getBoundingClientRect().top-B.getBoundingClientRect().top+B.scrollTop-hd.offsetHeight:keep;
}
function marked(text,tk){const f=document.createDocumentFragment(),re=new RegExp('('+tk.map(t=>t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')+')','ig');
  text.split(re).forEach((s,i)=>{if(!s)return;if(i%2){const m=document.createElement('mark');m.textContent=s;f.append(m)}else f.append(s)});return f}
function search(){
  const q=$('q').value.trim().toLowerCase(),B=$('res');
  found=new Set;foundN=D.projs.map(()=>0);if(q.length<2){B.hidden=true;B.textContent='';return}
  const tk=q.split(/\s+/),evs=[],rcs=[];
  // only what exists up to the date on the time line
  D.projs.forEach((P,p)=>{if(!count[p])return;const st=stateAt(P,count[p]),where={};
    for(const e in st.mem){if(!st.mem[e].length)continue;st.mem[e].forEach(r=>(where[r]=where[r]||[]).push(e));
      const nm=st.names[e].toLowerCase();if(tk.every(t=>nm.includes(t)))evs.push({p,e,name:st.names[e],n:st.mem[e].length,last:st.mem[e].map(r=>R[r].t).sort().pop()})}
    st.loose.forEach(r=>where[r]=where[r]||[]);
    for(const r in where){const x=R[r],ti=x.ti.toLowerCase(),hay=ti+'\n'+(x.tx+'\n'+x.f+' '+x.o.join(' ')+' '+x.k+' '+x.t).toLowerCase();
      if(tk.every(t=>hay.includes(t))){found.add(r);foundN[p]++;rcs.push({p,r,e:where[r][0]||null,top:tk.every(t=>ti.includes(t))?1:0})}}});
  evs.sort((a,b)=>a.last<b.last?1:-1);rcs.sort((a,b)=>(b.top-a.top)||(R[a.r].t<R[b.r].t?1:-1));
  const keep=B.scrollTop;B.hidden=false;B.textContent='';B.style.maxHeight=Math.max(160,H-200)+'px';
  B.append(el('p','lab',evs.length+' event'+(evs.length===1?'':'s')+' · '+rcs.length+' record'+(rcs.length===1?'':'s')+' · up to '+$('date').textContent));
  if(!evs.length&&!rcs.length){B.append(el('div','rt','Nothing in the records Grace can see up to this date.'));return}
  evs.slice(0,8).forEach(v=>{const b=el('button','hit');b.append(el('div','rt','Event · '+D.projs[v.p].name+' · '+v.n+' records · last '+v.last.slice(0,10)));const t=el('div','ti');t.append(marked(v.name,tk));b.append(t);b.onclick=()=>go(v.p,v.e,null);B.append(b)});
  rcs.slice(0,40).forEach(v=>{const x=R[v.r],b=el('button','hit');b.append(el('div','rt',D.projs[v.p].name+' · '+x.t.slice(0,10)+' · '+x.k+' · '+x.f));const t=el('div','ti');t.append(marked(x.ti,tk));b.append(t);
    const low=x.tx.toLowerCase(),i=Math.min(...tk.map(k=>low.indexOf(k)).filter(n=>n>=0));
    if(isFinite(i)){const a=Math.max(0,i-45),s=el('div','sn');s.append(marked((a?'…':'')+x.tx.slice(a,i+110).replace(/\s+/g,' ')+(i+110<x.tx.length?'…':''),tk));b.append(s)}
    b.onclick=()=>go(v.p,v.e,v.r);B.append(b)});
  if(rcs.length>40)B.append(el('div','rt','Showing the first 40 records; add a word to narrow it down.'));
  B.scrollTop=keep;
}
