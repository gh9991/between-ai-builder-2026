let evRow=null; // screen box of the card's Events line, set while the card is drawn
/* Drawing units follow the reference artboard. All hit regions are projected
   from the same coordinates as the visible project, event and record. */
const media = {};
let dirty = true, previousFrame = 0, lastSelection = -1, moving = false;
let motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;
let linksEnabled = true, tool = '', bubbles = [], sparks = [], overview = [];
const scene = document.createElement('canvas'), paint = scene.getContext('2d');
for (const name of ['depth','membrane','nucleus','axon']) {
  const img = new Image();
  img.onload = () => { media[name] = img; dirty = true; };
  img.src = 'assets/' + name + '.webp';
}
const places = [[.475,.452,381],[.157,.258,169],[.134,.665,174],[.812,.241,151],[.913,.475,149],[.800,.713,174]];
const hues = [269,37,278,175,226,212,310];
const accents = [272,199,37,277,214,33];
const hotelLabels = {W1:'Competition brief',W2:'Room layouts',W3:'Room count',W4:'Tower options',W5:'Site visit',W6:'Organiser Q&A',W7:'Tower review',W8:'Design review',W9:'Sky lobby',W10:'Ballroom',W11:'Entry booklet',W12:'Jury question'};
// During timeline playback a project takes the next slot when it first appears.
const firstAppearance = [...new Set(G.map(step => step.p))];
const lastSeen = p => ms(R[D.projs[p].steps[count[p]-1].r].t);
let timelineLayout = false, ringTurn = 0;
const projectOrder = () => {
  const rest = firstAppearance.filter(p => p !== sel && count[p] > 0);
  if (!timelineLayout) rest.sort((a,b) => lastSeen(b)-lastSeen(a) || a-b);
  const n = rest.length;
  const k=n>5?((ringTurn%n)+n)%n:0;
  return [sel,...rest.slice(k),...rest.slice(0,k)];
};
const colour = (h,l,a=1) => 'hsla('+h+',90%,'+l+'%,'+a+')';
const point = (x,y) => ({x,y});
const mix = (a,b,t) => a+(b-a)*t;
function ellipse(c,x,y,rx,ry,fill){
  if(rx<=0||ry<=0)return;
  c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);c.fillStyle=fill;c.fill();
}
function halo(c,x,y,r,h,a){
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,colour(h,83,a));g.addColorStop(.23,colour(h,62,a*.50));g.addColorStop(.55,colour(h,55,a*.15));g.addColorStop(1,colour(h,45,0));
  ellipse(c,x,y,r,r,g);
}
// Internal caustics are clipped to the existing bead silhouette.
function refraction(c,x,y,r,h){
  c.save();c.translate(x,y);c.scale(r,r);
  c.beginPath();c.arc(0,0,.95,0,TAU);c.clip();
  const streaks=[
    [-.98,-.46,-.38,-.55,-.32,.08,.05,-.03,.53,-.29,.46,-.71,.74,-.85],
    [-.91,.54,-.53,.31,-.39,.25,.05,-.03,.35,.08,.56,.64,.94,.52],
    [-.32,-.98,-.25,-.69,-.52,-.41,-.38,-.19,-.27,.20,-.49,.64,-.26,.96]
  ];
  for(const [ax,ay,bx,by,cx,cy,dx,dy,ex,ey,fx,fy,gx,gy] of streaks){
    c.beginPath();c.moveTo(ax,ay);c.bezierCurveTo(bx,by,cx,cy,dx,dy);c.bezierCurveTo(ex,ey,fx,fy,gx,gy);
    c.lineWidth=.038;c.strokeStyle=colour(h+8,95,.64);c.stroke();
  }
  halo(c,.05,-.03,.43,h,.75);ellipse(c,.05,-.03,.095,.085,colour(h,98));
  c.restore();
}
function bead(c,x,y,r,h){
  halo(c,x,y,r*2.5,h,.32);
  const g=c.createRadialGradient(x-r*.3,y-r*.35,0,x,y,r);
  [[0,99],[.14,92],[.32,71],[.6,51],[.79,67],[.94,82],[1,97]].forEach(([i,l])=>g.addColorStop(i,colour(h,l)));
  ellipse(c,x,y,r,r,g);ellipse(c,x-r*.3,y-r*.36,r*.15,r*.11,'#fcfcff');
  if(r>4)refraction(c,x,y,r,h);
}
function cubic(a,b,c,d,t){
  const s=1-t;return point(s*s*s*a.x+3*s*s*t*b.x+3*s*t*t*c.x+t*t*t*d.x,s*s*s*a.y+3*s*s*t*b.y+3*s*t*t*c.y+t*t*t*d.y);
}
// Curved two-sided membrane with separate refracted edges, taper and tiny inclusions.
function fibre(c,a,d,w,h,bow,seed,detail=true){
  const dx=d.x-a.x,dy=d.y-a.y,L=Math.hypot(dx,dy)||1,nx=-dy/L,ny=dx/L;
  const b=point(a.x+dx*.36+nx*bow,a.y+dy*.36+ny*bow),e=point(a.x+dx*.63-nx*bow*.58,a.y+dy*.63-ny*bow*.58);
  const path=new Path2D();path.moveTo(a.x+nx*w,a.y+ny*w);
  path.bezierCurveTo(b.x+nx*w*.27,b.y+ny*w*.27,e.x+nx*w*.41,e.y+ny*w*.41,d.x,d.y);
  path.bezierCurveTo(e.x-nx*w*.3,e.y-ny*w*.3,b.x-nx*w*.22,b.y-ny*w*.22,a.x-nx*w,a.y-ny*w);path.closePath();
  const g=c.createLinearGradient(a.x,a.y,d.x,d.y);
  g.addColorStop(0,colour(h,86,.8));g.addColorStop(.39,colour(h,52,.59));g.addColorStop(.69,colour(h+16,75,.83));g.addColorStop(1,colour(h,86,.62));
  c.fillStyle=g;c.fill(path);c.strokeStyle=colour(h,83,.73);c.lineWidth=Math.max(.38,w*.065);c.stroke(path);
  const mid=new Path2D();mid.moveTo(a.x,a.y);mid.bezierCurveTo(b.x,b.y,e.x,e.y,d.x,d.y);
  c.strokeStyle=colour(h,65,.085);c.lineWidth=w*1.55;c.stroke(mid);
  const at=t=>cubic(a,b,e,d,t);
  if(detail){
    const rnd=rng(seed);
    for(let j=0;j<9;j++){
      const t=.06+rnd()*.86,v=at(t),off=(rnd()-.5)*w*.69;
      ellipse(c,v.x+nx*off,v.y+ny*off,Math.max(.5,w*.15),Math.max(.4,w*.12),colour(j%4?h:32,85,.7));
    }
  }
  return at;
}
// The event stem and each record twig have independent birth times.
const branchCurrents = new Map();
let visibleCurrents = [];
const branchKey = (p,e,r='') => p+'|'+key(e,r);
// The entry cue grows along a few peripheral record twigs in the focused project.
let enteringFromDesk = false;
window.addEventListener('message', event => {
  if (window.parent !== window && event.source === window.parent &&
      event.origin === location.origin && event.data?.type === 'between-memory-enter') {
    branchCurrents.clear();
    enteringFromDesk = motion && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
});
function beginEntrance() {
  enteringFromDesk = false;
  const target = targets().find(o => o.p === sel);
  if (!target) return;
  cv.animate([
    {transform:'scale(.91)', transformOrigin:target.x+'px '+target.y+'px'},
    {transform:'scale(1)', transformOrigin:target.x+'px '+target.y+'px'}
  ], {duration:400, easing:'cubic-bezier(.18,.7,.24,1)'});
  const events = stateAt(D.projs[sel],count[sel]).mem;
  // Pick outward-facing lanes before the ones behind the project card on the left.
  const lanes = D.projs[sel].lanes.map((event,i) => ({
    event, behindCard: Math.cos(-1.65+i*2.39996) < -.75
  })).filter(lane => events[lane.event]?.length);
  lanes.sort((a,b) => Number(a.behindCard)-Number(b.behindCard));
  const entranceLimit = 6;
  const groups = lanes.map(({event}) => [...new Set(events[event])].map(id => branchKey(sel,event,id)));
  // Take one outer twig per lane before taking a second twig from the same lane.
  while (branchCurrents.size < entranceLimit && groups.some(group => group.length)) {
    for (const group of groups) {
      if (group.length) branchCurrents.set(group.pop(),{start:null,duration:1250,growFromFork:true});
      if (branchCurrents.size === entranceLimit) break;
    }
  }
  dirty = true;
}
function clearEntranceLights() {
  for (const [id,signal] of branchCurrents) {
    if (signal.growFromFork) branchCurrents.delete(id);
  }
}
function signalNewBranches(previousCounts) {
  const duration = Math.max(600, 1250 / Math.sqrt(timer ? speed : 1));
  const signal = {start:null, duration};
  D.projs.forEach((project,p) => {
    if (count[p] <= previousCounts[p]) return;
    const before = stateAt(project,previousCounts[p]).mem;
    const after = stateAt(project,count[p]).mem;
    for (const [event,records] of Object.entries(after)) {
      const old = new Set(before[event]);
      if (!old.size && records.length) branchCurrents.set(branchKey(p,event),signal);
      for (const record of records) {
        if (!old.has(record)) branchCurrents.set(branchKey(p,event,record),signal);
      }
    }
  });
}
function registerCurrent(id,at,h,r,o,opacity) {
  const signal = branchCurrents.get(id);
  if (signal) visibleCurrents.push({id,signal,at,h,r,o,opacity});
}
const twigGrowthMs = 900;
function shadeEntrance(c,now) {
  // The entry twigs share a start frame. Use their clock for the ambient light.
  for (const signal of branchCurrents.values()) {
    if (!signal.growFromFork) continue;
    const t = Math.min(1,(now-(signal.start ?? now))/twigGrowthMs);
    if (t < 1) {
      const light = t*t*(3-2*t);
      c.save();
      c.globalAlpha = .70*(1-light);
      c.fillStyle = '#010410';
      c.fillRect(0,0,W,H);
      c.restore();
    }
    break;
  }
}
function drawBranchCurrent(c,{at,h,r,o,opacity},age) {
  const head = Math.min(1,age/.72), tail = Math.min(head,Math.max(0,(age-.34)/.72));
  const tip = at(head);
  c.save();
  c.beginPath();c.ellipse(o.x,o.y,o.r*.992,o.r*o.aspect*.992,0,0,TAU);c.clip();
  c.globalAlpha = opacity * Math.min(1,(1-age)/.22);
  c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath();
  const from = at(tail);c.moveTo(from.x,from.y);
  for (let i=1;i<=9;i++) {
    const v=at(mix(tail,head,i/9));c.lineTo(v.x,v.y);
  }
  c.lineWidth=r*6;c.strokeStyle=colour(h,57,.30);c.stroke();
  c.lineWidth=r*3.2;c.strokeStyle=colour(h,73,.88);c.stroke();
  c.lineWidth=r*1.6;c.strokeStyle='#f9ffff';c.stroke();
  const arrival = Math.max(0,(age-.72)/.28);
  halo(c,tip.x,tip.y,r*(8+6*arrival),h,1);
  ellipse(c,tip.x,tip.y,r*1.55,r*1.55,'#ffffff');
  if (arrival>0) {
    c.beginPath();c.arc(tip.x,tip.y,r*(2+6*arrival),0,TAU);
    c.lineWidth=r*.8;c.strokeStyle=colour(h,90,1-arrival);c.stroke();
  }
  c.restore();
}
function drawCurrents(c,now) {
  for (const [id,signal] of branchCurrents) {
    if (signal.start === null) signal.start = now;
    if (now-signal.start >= signal.duration) branchCurrents.delete(id);
  }
  for (const current of visibleCurrents) {
    const {id,signal} = current;
    if (branchCurrents.get(id) !== signal) continue;
    const age = (now-signal.start)/signal.duration;
    drawBranchCurrent(c,current,age);
  }
}
const filmCache=new Map();
function branchFilm(h){
  const key=Math.round(h/12)*12;
  if(!filmCache.has(key)){
    const tile=document.createElement('canvas');tile.width=640;tile.height=214;
    const ctx=tile.getContext('2d');ctx.filter='hue-rotate('+(key-252)+'deg) saturate(1.28) brightness(1.23)';
    ctx.drawImage(media.axon,0,0,tile.width,tile.height);filmCache.set(key,tile);
  }
  return filmCache.get(key);
}
// Bend narrow strips of glass film along the live spline. No coordinates or
// event identities are encoded in the material image.
function lightFilm(c,at,len,h,scale){
  if(!media.axon)return;
  const tile=branchFilm(h),slices=22,sw=tile.width*.925/slices,ht=len*scale;
  for(let i=0;i<slices;i++){
    const a=at(i/slices),b=at((i+1)/slices),dx=b.x-a.x,dy=b.y-a.y;
    c.save();c.translate(a.x,a.y);c.rotate(Math.atan2(dy,dx));
    c.drawImage(tile,tile.width*.075+i*sw,0,sw,tile.height,0,-ht*.466,Math.hypot(dx,dy)+.65,ht);c.restore();
  }
}
function edgeCoords(o,v){
  const dx=v.x-o.x,dy=v.y-o.y;const len=Math.sqrt((dx/o.r)**2+(dy/(o.r*o.aspect))**2);
  return point(o.x+dx/len,o.y+dy/len);
}
// Widen the last few pixels at the actual attachment, allowing the shell to
// hide the base of the flare. The original axon texture continues through it.
function attachment(c,at,width,hue){
  const root=at(0),along=at(.07),dx=along.x-root.x,dy=along.y-root.y;
  const length=Math.hypot(dx,dy);
  if(length<1)return;
  const reach=Math.min(width*4.6,length*1.85);
  c.save();c.translate(root.x,root.y);c.rotate(Math.atan2(dy,dx));
  const film=c.createLinearGradient(-width*.4,0,reach,0);
  film.addColorStop(0,colour(hue,87,.65));film.addColorStop(.38,colour(hue,74,.30));film.addColorStop(1,colour(hue,60,0));
  c.fillStyle=film;c.beginPath();c.moveTo(-width*.45,-width*2.5);
  c.bezierCurveTo(0,-width*1.5,reach*.33,-width*.54,reach,-width*.32);
  c.lineTo(reach,width*.32);c.bezierCurveTo(reach*.33,width*.54,0,width*1.5,-width*.45,width*2.5);
  c.closePath();c.fill();c.restore();
}
function cover(c,img,w,h){
  const k=Math.max(w/img.width,h/img.height);
  c.drawImage(img,(w-img.width*k)/2,(h-img.height*k)/2,img.width*k,img.height*k);
}
function vessel(c,o,p){
  c.save();c.translate(o.x,o.y);c.scale(o.r,o.r*o.aspect);
  const shade=c.createRadialGradient(-.22,-.30,0,.04,.05,1.06);
  shade.addColorStop(0,'rgba(3,10,22,.91)');shade.addColorStop(.64,'rgba(5,13,28,.90)');shade.addColorStop(.88,colour(hues[p%hues.length],16,.85));shade.addColorStop(.968,colour(hues[p%hues.length],31,.73));shade.addColorStop(1,colour(hues[p%hues.length],28,.35));
  ellipse(c,0,0,1,1,shade);
  c.globalCompositeOperation='screen';
  if(media.membrane){
    c.rotate([-.17,.24,.11,-.19,0,.38,-.46][p%7]);
    c.drawImage(media.membrane,-1.042,-1.042,2.084,2.084);
    const rim=c.createConicGradient(-1.8,0,0);
    [[0,'#b7b5fc80'],[.12,'#99f5ffd8'],[.22,'#9bdaff46'],[.34,'#374e750b'],[.44,'#59daeaaa'],[.55,'#cc89ffc4'],[.67,'#592e8309'],[.78,'#997cfb6e'],[.87,'#78b0fe22'],[1,'#b7b5fc80']].forEach(([t,col])=>rim.addColorStop(t,col));
    c.strokeStyle=rim;c.lineWidth=.008;c.beginPath();c.arc(0,0,.992,0,TAU);c.stroke();
  }
  c.restore();
}
function text(c,t,x,y,size,weight=500,tint='#f6f9ff',max){
  c.font=weight+' '+size+'px -apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif';
  c.fillStyle=tint;c.shadowColor='#020510';c.shadowBlur=4;
  if(max)c.fillText(t,x,y,max);else c.fillText(t,x,y);
  c.shadowBlur=0;
}
function box(c,x,y,w,h,r,fill,line){
  c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();
  if(line){c.strokeStyle=line;c.lineWidth=.8;c.stroke();}
}
function icon(c,x,y,size,kind,hue){
  c.save();c.translate(x,y);c.scale(size/24,size/24);c.lineWidth=1.45;c.lineJoin='round';c.strokeStyle=colour(hue,86);c.shadowColor=colour(hue,67);c.shadowBlur=6;
  const paths={
    cube:'M12 2 22 7.4 22 18 12 23 2 18 2 7.4 Z M2 7.4 12 13 22 7.4 M12 13 V23',
    layers:'M1 7 12 1 23 7 12 13 Z M1 12 12 18 23 12 M1 17 12 23 23 17',
    nodes:'M12 4 4 19 H20 Z',cal:'M3 6 H21 V21 H3 Z M3 10 H21 M8 2 V8 M16 2 V8',
    leaf:'M3 21 Q4 4 21 3 Q20 20 7 18 M4 21 17 7',
    plan:'M3 21 V6 L14 2 V21 Z M14 9 H21 V21 H2 M7 7 V10 M11 7 V10 M7 13 V16 M11 13 V16',
    book:'M12 6 Q7 3 2 4 V20 Q7 19 12 22 Q17 19 22 20 V4 Q16 3 12 6 V22'
  };
  c.stroke(new Path2D(paths[kind]||paths.layers));c.restore();
}
function status(c,x,y,quiet,k){
  const t=quiet?'Quiet':'Active',w=(quiet?66:76)*k;
  box(c,x,y,w,22*k,12*k,quiet?'#252d50cc':'#0a454bbf',quiet?'#5a698e':'#46adae');
  text(c,'✓ '+t,x+8*k,y+15*k,12*k,600,quiet?'#d3ddff':'#bbfff2');
}
function projectTitle(c,p,o,state,total){
  const big=p===sel,k=o.r/(big?381:169),P=D.projs[p],quiet=G[g].t-ms(R[P.steps[count[p]-1].r].t)>28*DAY;
  const x=o.x-o.r*(big?.81:.7),y=o.y-o.r*(big?.47:.63);
  const iconSize=(big?36:29)*k, ix=x+(big?24:22)*k,iy=y+(big?34:22)*k;
  const badge=c.createRadialGradient(ix,iy,0,ix,iy,iconSize*.99);badge.addColorStop(0,'#202e54e0');badge.addColorStop(1,'#14264155');ellipse(c,ix,iy,iconSize*.95,iconSize*.95,badge);
  icon(c,ix-iconSize/2,iy-iconSize/2,iconSize,big?'cube':['layers','plan','plan','leaf','cube','book','plan'][p%7],big?211:hues[p%hues.length]);
  const tx=x+(big?72:49)*k, fs=(big?29:19)*k;
  if(big)text(c,'Project',tx,y+18*k,18*k);
  const lines=[];let line='';const width=big?270*k:165*k;
  for(const word of P.name.split(' ')){const trial=line?line+' '+word:word;c.font='600 '+fs+'px Arial';if(line&&c.measureText(trial).width>width){lines.push(line);line=word;}else line=trial;}lines.push(line);
  let yy=y+(big?49:20)*k;for(const t of lines){text(c,t,tx,yy,fs,650);yy+=(big?31:21)*k;}
  status(c,tx,yy-(big?18:9)*k,quiet,k);
  if(!big)return;
  const cy=yy+15*k,cardX=x-9*k, cw=182*k,ch=160*k;
  box(c,cardX,cy,cw,ch,14*k,'rgba(6,16,29,.84)','rgba(124,157,207,.25)');
  const events=Object.keys(state.mem).filter(e=>state.mem[e].length);
  const active=events.filter(e=>state.mem[e].some(id=>G[g].t-ms(R[id].t)<=28*DAY)).length;
  const forks=Object.keys(P.kids).filter(key=>key!=='soma'&&P.kids[key].filter(i=>P.N[i].birth<count[p]).length>1).length;
  [[events.length+' Events','cal'],[total+' Records','nodes'],[forks+' Branch points','layers']].forEach(([t,ic],i)=>{
    icon(c,cardX+15*k,cy+(13+31*i)*k,16*k,228);text(c,t,cardX+40*k,cy+(26+31*i)*k,14*k,500,'#d9e3f4');
  });
  // the Events line opens the project's event list (see target() in controls.js)
  evRow={x0:cardX,y0:cy+4*k,x1:cardX+cw,y1:cy+37*k};text(c,'›',cardX+cw-22*k,cy+27*k,17*k,500,'#8fb3ff');
  box(c,cardX+12*k,cy+107*k,cw-24*k,1*k,0,'#26344a');
  text(c,'Active events',cardX+14*k,cy+129*k,13*k);text(c,active+'/'+events.length,cardX+139*k,cy+129*k,13*k);
  box(c,cardX+14*k,cy+139*k,cw-28*k,7*k,4*k,'#253149');
  if(active)box(c,cardX+14*k,cy+139*k,(cw-28*k)*active/events.length,7*k,4*k,'#62def0');
  return {x:cardX,y:y-4*k,w:Math.max(cw,tx-cardX+Math.min(width,fs*P.name.length*.5)),h:cy+ch-y+4*k};
}
function shortTitle(p,e,name){
  if(D.projs[p].name==='Grand Hotel tower'&&hotelLabels[e]){
    // Edited compact labels apply only once those words are supported by the current event.
    const compact=hotelLabels[e];if(compact.toLowerCase().split(/\s+/).some(w=>name.toLowerCase().includes(w)))return compact;
  }
  const a=name.split(/[:：]/)[0].split(/\s+/);return a.length<=3?a.join(' '):a.slice(0,3).join(' ')+'…';
}
function overlaps(a,b){return a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;}
function drawCell(c,o,p){
  const P=D.projs[p],st=stateAt(P,count[p]),big=p===sel;
  const records=new Set([...Object.values(st.mem).flat(),...st.loose]);
  vessel(c,o,p);
  const k=o.r,zn=big?Z:1,rr=k*zn,core=point(o.x+k*(big?.255:.04)+(big?pan[0]:0),o.y+k*(big?-.023:.245)+(big?pan[1]:0));
  o.core=core;P.X=o.x;P.Y=o.y;P.Rr=k;P.CXn=core.x;P.CYn=core.y;
  c.save();c.beginPath();c.ellipse(o.x,o.y,k*.992,k*o.aspect*.992,0,0,TAU);c.clip();c.globalCompositeOperation='screen';
  const rnd=rng(1167+p*147);
  // Fine inclusions collect towards the glass rim, like oblique optical scatter.
  for(let i=0;i<(big?550:180);i++){
    const a=rnd()*TAU,t=Math.pow(rnd(),.22)*.985,s=(.0007+.0031*rnd()**3)*k;
    ellipse(c,o.x+Math.cos(a)*t*k,o.y+Math.sin(a)*t*k*o.aspect,s,s*.74,colour([196,270,32,214][i%4],80,rnd()*.56));
  }
  const labels=[],events=P.lanes.filter(e=>st.mem[e]?.length);
  const focused=big && picked?.p===p ? picked.e : null;
  if(focused)events.sort((a,b)=>Number(a===focused)-Number(b===focused));
  events.forEach(e=>{
    const ids=[...new Set(st.mem[e])], lane=P.lanes.indexOf(e),random=rng(877+lane*911+p*137);
    const angle=(big?-1.65:1.89+p*.66)+lane*2.39996;
    const vx=Math.cos(angle),vy=Math.sin(angle);
    const length=(big?(vx<-.3?.73:.63):.91)*(.73+.48*random());
    const tip=point(core.x+rr*vx*length,core.y+rr*vy*length*(big?1:.72));
    const h=big?accents[lane%6]:hues[p%hues.length]+(lane%3-1)*19;
    const quiet=G[g].t-Math.max(...ids.map(id=>ms(R[id].t)))>28*DAY;
    const selected=e===focused;
    c.globalAlpha=focused ? (selected?1:.18) : (quiet?.67:.96);
    const arch=(random()-.5)*rr*.58,at=fibre(c,core,tip,rr*(big?.008:.011),h,arch,lane);
    registerCurrent(branchKey(p,e),at,h,Math.max(1.4,rr*.008),o,c.globalAlpha);
    c.save();c.globalAlpha*=.76;lightFilm(c,at,rr*length,h,.38+random()*.20);c.restore();
    for(let j=0;j<Math.max(2,Math.round(4*length));j++){
      const t=.20+j*.08,v=at(t),side=j%2?1:-1,ex=(.056+random()*.09)*rr,an=angle+side*(.6+random()*.56);
      const end=point(v.x+Math.cos(an)*ex,v.y+Math.sin(an)*ex);
      const twig=fibre(c,v,end,rr*.0055,h+9,ex*(random()-.5)*.7,lane+j,false);
      const b=twig(.57);fibre(c,b,point(b.x+ex*.33*Math.cos(an+side*.66),b.y+ex*.33*Math.sin(an+side*.66)),rr*.0028,h,3,j,false);
    }
    ids.forEach((id,j)=>{
      const t=.17+.78*(j+1)/(ids.length+1),v=at(t),side=(j%2?1:-1),f=rr*(.04+random()*.13),an=angle+side*(.64+random()*.51);
      const end=point(v.x+Math.cos(an)*f,v.y+Math.sin(an)*f);
      const radius=rr*(big?.008:.010)*(1+random()*.55);
      const hue=j%5===0?35:h;
      const idKey=branchKey(p,e,id);
      const twig=fibre(c,v,end,rr*.009,h+.1*j,f*.16*side,j);
      const width=branchCurrents.get(idKey)?.growFromFork ? Math.max(1.9,rr*.009) : Math.max(1.3,rr*.007);
      registerCurrent(idKey,twig,hue,width,o,c.globalAlpha);
      if(selected)halo(c,end.x,end.y,radius*4.6,hue,.95);
      bead(c,end.x,end.y,radius*(selected?1.24:1),hue);
      if(big){hits.push({x:end.x,y:end.y,e,r:id});if(found.has(id)){c.strokeStyle='#ffd175';c.lineWidth=1.5;c.beginPath();c.arc(end.x,end.y,rr*.02+2,0,TAU);c.stroke();}}
    });
    if(selected){
      halo(c,tip.x,tip.y,rr*.088,h,.92);
      c.beginPath();c.arc(tip.x,tip.y,rr*.038,0,TAU);
      c.strokeStyle=colour(h,94,.95);c.lineWidth=Math.max(1,rr*.003);c.stroke();
    }
    bead(c,tip.x,tip.y,rr*(big?.026:.014)*(1+Math.min(ids.length,8)*.033),h);
    if(big){hits.push({x:tip.x,y:tip.y,e,r:null});labels.push({e,x:tip.x,y:tip.y,a:angle,quiet,name:shortTitle(p,e,st.names[e])});}
    if(focused?selected:!quiet)sparks.push({at,h,phase:random(),r:Math.max(.9,k*.004),o});
  });
  c.globalAlpha=focused?.20:1;
  st.loose.forEach((id,i)=>{
    const a=i*2.399+.4,v=point(core.x+Math.cos(a)*.16*rr,core.y+Math.sin(a)*.16*rr);
    bead(c,v.x,v.y,rr*.008,190);if(big)hits.push({x:v.x,y:v.y,e:null,r:id});
  });
  c.globalAlpha=focused?.60:1;
  const h=big?36:hues[p%hues.length];halo(c,core.x,core.y,k*(big?.21:.29),h,.44);
  const nr=k*(big?.28:.31)*Math.sqrt(zn);
  if(media.nucleus)c.drawImage(media.nucleus,core.x-nr,core.y-nr,nr*2,nr*2);
  else bead(c,core.x,core.y,nr*.3,h);
  c.globalCompositeOperation='source-over';
  const iris=nr*(big?.205:.185),warm=big||p===1?37:hues[p%hues.length];
  o.coreRadius=iris;
  const lens=c.createRadialGradient(core.x-iris*.23,core.y-iris*.27,0,core.x,core.y,iris);
  [[0,99,.96],[.22,93,.9],[.41,74,.68],[.69,64,.75],[.88,83,.9],[.96,97,.98],[1,78,.8]].forEach(([t,l,a])=>lens.addColorStop(t,colour(warm,l,a)));
  ellipse(c,core.x,core.y,iris,iris,lens);
  refraction(c,core.x,core.y,iris,warm);
  c.restore();
  const occlusion=(!big||Z<1.3)?projectTitle(c,p,o,st,records.size):null;
  if(big){
    const occupied=occlusion?[occlusion]:[];
    for(const item of labels.sort((a,b)=>Number(b.e===focused)-Number(a.e===focused)||Number(a.quiet)-Number(b.quiet))){
      if(labs.length>=(W<620?2:6))break;
      const fs=Math.max(10,k*.041),y=item.y+(Math.sin(item.a)>.45?fs*1.8:-fs*1.15);
      c.font='600 '+fs+'px Arial';const w=c.measureText(item.name).width,x=item.x-w/2;
      const box={x:x-3,y:y-fs,w:w+6,h:fs+5};
      if([x,x+w].some(q=>Math.hypot((q-o.x)/k,(y-o.y)/(k*o.aspect))>.96)||occupied.some(b=>overlaps(box,b)))continue;
      text(c,item.name,x,y,fs,600,focused?(item.e===focused?'#fff1c8':'#828999'):'#f6f9ff');occupied.push(box);labs.push({x0:box.x,y0:box.y,x1:box.x+box.w,y1:box.y+box.h,e:item.e});
    }
  }
}
function redraw(){
  if(!W||!H)return;
  const c=paint;
  c.setTransform(dpr,0,0,dpr,0,0);c.globalAlpha=1;c.fillStyle='#02060c';c.fillRect(0,0,W,H);
  if(media.depth)cover(c,media.depth,W,H);
  if(media.membrane&&media.nucleus){
    c.save();c.globalCompositeOperation='screen';c.filter='blur(5px)';
    for(const [x,y,r,a] of [[.31,.015,.13,.47],[.439,-.045,.083,.55],[.997,.219,.095,.42],[.025,.84,.088,.51],[.244,.921,.11,.56],[.561,.995,.157,.45],[.963,.748,.075,.45]]){
      const radius=H*r;c.globalAlpha=a;c.drawImage(media.membrane,x*W-radius,y*H-radius,2*radius,2*radius);
      c.drawImage(media.nucleus,x*W-radius*.7,y*H-radius*.7,1.4*radius,1.4*radius);
    }
    c.restore();
  }
  hits=[];labs=[];sparks=[];visibleCurrents=[];evRow=null;
  c.save();c.globalCompositeOperation='screen';
  for(const pair of overview){
    if(!linksEnabled)break;
    const a=bubbles[pair.a],b=bubbles[pair.b];if(!a||!b||!a.show||!b.show)continue;
    const start=edgeCoords(a,b),end=edgeCoords(b,a),m=point(mix(start.x,end.x,.53),mix(start.y,end.y,.53)-Math.min(a.r,b.r)*.05);
    const w=Math.min(a.r,b.r)*.045;
    c.save();const clip=new Path2D();clip.rect(0,0,W,H);for(const o of bubbles){if(o&&o.show&&o!==a&&o!==b){clip.moveTo(o.x+o.r,o.y);clip.ellipse(o.x,o.y,o.r*1.003,o.r*o.aspect*1.003,0,0,TAU);}}c.clip(clip,'evenodd');
    const a1=fibre(c,start,m,w,258,w*1.8,77),a2=fibre(c,end,m,w*.86,220,-w*1.7,89);
    attachment(c,a1,w,260);attachment(c,a2,w*.86,211);
    lightFilm(c,a1,Math.hypot(m.x-start.x,m.y-start.y),245,.14);
    lightFilm(c,a2,Math.hypot(m.x-end.x,m.y-end.y),218,.13);
    halo(c,start.x,start.y,w*2.4,272,.37);c.restore();
  }
  c.restore();
  bubbles.filter(b=>b.show).sort((a,b)=>Number(a.p===sel)-Number(b.p===sel)).forEach(o=>drawCell(c,o,o.p));
}
function targets(){
  const order=projectOrder().filter(p=>count[p]>0),small=W<650,unit=Math.min(W/1672,H/941);
  return order.slice(0,small?3:6).map((p,i)=>{
    if(small){const v=[[.49,.39,.495],[.255,.68,.218],[.747,.68,.218]][i];return {p,x:W*v[0],y:H*v[1],r:Math.min(W*v[2],H*(i?.125:.238)),aspect:.98};}
    const [x,y,r]=places[i];return {p,x:W*x,y:H*y,r:r*unit,aspect:i===0?.924:.966};
  });
}
function layout(){
  const dest=targets();bubbles.forEach(o=>o.show=false);
  moving=false;
  dest.forEach(t=>{
    const b=bubbles[t.p]||(bubbles[t.p]={...t});b.show=true;b.p=t.p;b.aspect=t.aspect;
    for(const q of ['x','y','r']){
      const d=t[q]-b[q];if(motion&&Math.abs(d)>.6){moving=true;b[q]+=d*.27;}else b[q]=t[q];
    }
  });
}
function updateLinks(){
  overview=[];
  for(const [key,ids] of Object.entries(share)){
    const [a,b]=key.split('-').map(Number),seen=p=>new Set(D.projs[p].steps.slice(0,count[p]).map(s=>s.r));
    const A=seen(a),B=seen(b),n=ids.filter(r=>A.has(r)&&B.has(r)).length;
    if(n)overview.push({a,b,n});
  }
}
function frame(now){
  requestAnimationFrame(frame);if(document.hidden)return;
  if(W!==cv.clientWidth||H!==cv.clientHeight){
    W=cv.clientWidth;H=cv.clientHeight;dpr=Math.min(2,window.devicePixelRatio||1);
    for(const el of [cv,scene]){el.width=Math.round(W*dpr);el.height=Math.round(H*dpr);}
    dirty=true;bubbles=[];
  }
  if(enteringFromDesk && W && H) beginEntrance();
  if(!W||!H||(!dirty&&!moving&&(!motion||now-previousFrame<42)))return;
  previousFrame=now;
  if(lastSelection!==sel){dirty=true;lastSelection=sel;}
  if(dirty||moving){layout();redraw();dirty=false;}
  cx.setTransform(1,0,0,1,0,0);cx.drawImage(scene,0,0);
  if(motion){
    cx.setTransform(dpr,0,0,dpr,0,0);
    shadeEntrance(cx,now);
    cx.globalCompositeOperation='screen';
    for(const s of sparks){
      const t=(now/6300+s.phase)%1,v=s.at(t);
      if(Math.hypot((v.x-s.o.x)/s.o.r,(v.y-s.o.y)/(s.o.r*s.o.aspect))>.97)continue;
      halo(cx,v.x,v.y,s.r*3.3,s.h,.45);ellipse(cx,v.x,v.y,s.r,s.r*.75,'#e6eaffb0');
    }
    drawCurrents(cx,now);
    cx.globalCompositeOperation='source-over';
  }
}
