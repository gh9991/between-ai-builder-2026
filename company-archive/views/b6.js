// Each bead belongs to one receipt. Shared highlights use the two first-seen dates.
import * as T from '../vendor/three.module.js';
import { metal, luminousDisc } from '../materials.js';
import { t } from './lang.js';

const overview = { t: [0, 3.45, 0], r: 42, th: .04, ph: .94, fov: 36 };
const radius = .238, pitch = .392, base = .58, orbit = 10.9;
const places = [];
// Offset hexagonal layers keep the coloured bands legible around the whole vessel.
for (let row = -5; row <= 5; row++) {
  for (let col = -5; col <= 5; col++) {
    const x = (col + (Math.abs(row) % 2) / 2) * radius * 2.04;
    const z = row * radius * 1.77;
    if (Math.hypot(x, z) < 1.91) places.push([x, z]);
  }
}
places.sort((a,b) => Math.atan2(a[1],a[0]) - Math.atan2(b[1],b[0]));
const stackHeight = n => base + radius * 2 + pitch * Math.floor(Math.max(0,n-1) / places.length);
const towers = [], byId = new Map(), beads = [], lens = new T.Object3D(), color = new T.Color();
const landing = new Map();
const connections = [];
let ctx, instances, previousDay, time = 0;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

function glass() {
  return new T.ShaderMaterial({
    transparent:true, depthWrite:false, side:T.FrontSide,
    vertexShader:`
      varying vec3 N,V; varying float h;
      void main(){ vec4 p=modelViewMatrix*vec4(position,1.);
        N=normalMatrix*normal; V=-p.xyz; h=uv.y; gl_Position=projectionMatrix*p; }`,
    fragmentShader:`
      varying vec3 N,V; varying float h;
      void main(){
        vec3 n=normalize(N), v=normalize(V);
        float edge=pow(1.-abs(dot(n,v)),2.7);
        float strip=pow(max(dot(normalize(n.xz),normalize(vec2(-.77,.64))),0.),92.);
        float fine=pow(max(dot(normalize(n.xz),normalize(vec2(.94,.33))),0.),260.);
        float contour=smoothstep(.10,.30,h)*(1.-smoothstep(.66,.95,h));
        vec3 rgb=mix(vec3(.18,.42,.50),vec3(.57,.91,1.),edge);
        rgb+=strip*vec3(.67,.83,1.)+fine*vec3(1.,.64,.37);
        gl_FragColor=vec4(rgb,.035+.60*edge+(.36*strip+.55*fine)*(.4+.6*contour));
      }`
  });
}

function torus(group, r, tube, y, material) {
  const ring = new T.Mesh(new T.TorusGeometry(r,tube,10,72),material);
  ring.rotation.x = Math.PI/2; ring.position.y=y; group.add(ring);
  return ring;
}

function buildJar(group,user,angle) {
  const x = Math.sin(angle)*orbit, z = Math.cos(angle)*orbit;
  const vessel = new T.Group(); vessel.position.set(x,0,z); group.add(vessel);
  const lip = new T.MeshPhysicalMaterial({color:0xb4f3ff,metalness:.39,roughness:.13,clearcoat:1});
  const bronze = metal(0x9c7752);
  const body = new T.Group(); vessel.add(body);
  // Rounded foot, straight barrel, curved shoulder, folded lip and open interior.
  const profile = [[1.88,0],[2.07,.012],[2.17,.038],[2.2,.075],[2.2,.86],
    [2.18,.89],[2.12,.915],[1.91,.947],[1.87,.963],[1.87,.986],
    [1.96,.991],[1.99,.995],[1.97,1],[1.87,1],[1.83,.995],[1.83,.97]];
  const shell = new T.Mesh(new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),80),glass());
  shell.userData.personId=user.id; body.add(shell);
  const rim=torus(vessel,1.92,.058,0,lip);
  const foot=new T.Mesh(new T.CylinderGeometry(2.04,1.93,.22,72),metal(0x344958));
  foot.position.y=.17; vessel.add(foot);
  torus(vessel,2.03,.042,.27,bronze);
  torus(vessel,2.12,.045,.41,lip);
  const underlight=luminousDisc(3.4,[[0,'rgba(143,236,255,.55)'],[.50,'rgba(77,183,217,.25)'],
    [.65,'rgba(148,224,239,.36)'],[.72,'rgba(63,154,189,.12)'],[1,'rgba(0,0,0,0)']]);
  underlight.position.y=.035; vessel.add(underlight);
  const label=ctx.label(new T.Vector3(x,0,z),'orb-name');
  const tower={user,x,z,body,rim,label,count:0,shared:0,counts:ctx.FAMILY.map(()=>0),beads:[],height:0};
  towers.push(tower); byId.set(user.id,tower);
}

function put(bead,offset=0) {
  lens.position.set(bead.x,bead.y+offset,bead.z); lens.scale.setScalar(1);
  lens.updateMatrix(); instances.setMatrixAt(bead.index,lens.matrix);
}

function build(ctxValue, group) {
  ctx=ctxValue;
  const sorted=[...ctx.users].sort((a,b)=>ctx.D.totals[b.id]-ctx.D.totals[a.id]);
  // The tallest vessel sits at the rear of the orbit. The two front jars frame the open centre.
  sorted.forEach((u,i)=>buildJar(group,u,Math.PI + Math.ceil(i/2)*(i%2?-1:1)*2*Math.PI/sorted.length));
  for (const [i,a] of towers.entries()) {
    for (const b of towers.slice(i+1)) {
      const path=new T.QuadraticBezierCurve3(
        new T.Vector3(a.x,.12,a.z),
        new T.Vector3((a.x+b.x)*.34,.5,(a.z+b.z)*.34),
        new T.Vector3(b.x,.12,b.z));
      const line=new T.Line(new T.BufferGeometry().setFromPoints(path.getPoints(32)),ctx.lineMat(0xe8c38e,0));
      group.add(line); connections.push({a,b,line});
    }
  }
  const deck=new T.Mesh(new T.CylinderGeometry(13.75,13.58,.30,128),metal(0x172a38));
  deck.position.y=-.19; group.add(deck);
  torus(group,13.61,.032,-.26,metal(0xb98c59));
  torus(group,13.56,.017,-.032,metal(0x6e949e));
  group.add(ctx.ringMesh(orbit,0x96babe,.29,.018));
  const sharedDates=new Map();
  for (const [record,user,kind,firstSeen] of ctx.D.orbReceipts) {
    const tower=byId.get(user), day=ctx.dayOf(firstSeen);
    if (!sharedDates.has(record)) sharedDates.set(record,new Map());
    const readers=sharedDates.get(record); readers.set(user,day);
    const family=ctx.famOfKind[ctx.D.kinds.indexOf(kind)];
    const bead={family,day,readers,index:beads.length,shown:false};
    beads.push(bead); tower.beads.push(bead);
  }
  towers.forEach(jar=>jar.beads.sort((a,b)=>a.family-b.family || a.day-b.day));
  const enamel=new T.MeshPhysicalMaterial({color:0xffffff,roughness:.19,metalness:.10,
    clearcoat:1,clearcoatRoughness:.09,envMapIntensity:1.65});
  // Curved internal colour and a small opposing caustic give each bead optical depth.
  enamel.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      float caustic=pow(max(dot(normal,normalize(vec3(.44,-.67,.60))),0.),8.);
      float pearl=pow(max(dot(normal,normalize(vec3(-.43,.66,.63))),0.),52.);
      float facing=clamp(dot(normal,normalize(vViewPosition)),0.,1.);
      float innerRim=exp(-pow((facing-.47)*7.,2.));
      totalEmissiveRadiance+=diffuseColor.rgb*(.06+1.14*caustic+.28*innerRim)
        +pearl*1.35*sqrt(diffuseColor.rgb);
    `);
  };
  instances=new T.InstancedMesh(new T.SphereGeometry(radius,14,10),enamel,beads.length);
  instances.frustumCulled=false;
  lens.scale.setScalar(0); lens.updateMatrix();
  for(const bead of beads) instances.setMatrixAt(bead.index,lens.matrix);
  group.add(instances);
}

function update({day,sel}) {
  const animate=previousDay!==undefined && day>previousDay && !reduced.matches;
  if (day < previousDay || reduced.matches) landing.clear();
  for(const jar of towers) {
    jar.count=0; jar.shared=0; jar.counts.fill(0);
    for(const bead of jar.beads) {
      if(bead.day>day) {
        if(bead.shown) { lens.scale.setScalar(0); lens.updateMatrix(); instances.setMatrixAt(bead.index,lens.matrix); }
        bead.shown=false; continue;
      }
      const slot=jar.count++, layer=Math.floor(slot/places.length);
      const [dx,dz]=places[slot%places.length], a=layer*2.39996;
      bead.x=jar.x+dx*Math.cos(a)-dz*Math.sin(a); bead.z=jar.z+dz*Math.cos(a)+dx*Math.sin(a);
      bead.y=base+radius+layer*pitch; jar.counts[bead.family]++;
      const common=sel && bead.readers.get(sel)<=day;
      if(common) jar.shared++;
      color.setHex(ctx.FAMILY[bead.family].color);
      color.offsetHSL(0,.10,-.045);
      if(sel && !common) color.multiplyScalar(.09);
      instances.setColorAt(bead.index,color);
      if(animate && !bead.shown) landing.set(bead,{start:time,from:Math.max(2,jar.height+1-bead.y)});
      const fall=landing.get(bead);
      const progress=fall ? Math.min(1,(time-fall.start)/.48) : 1;
      put(bead,fall ? fall.from*(1-progress*progress) : 0); bead.shown=true;
    }
    jar.height=Math.max(2.55,stackHeight(jar.count)+1.20);
    jar.body.scale.y=jar.height; jar.rim.position.y=jar.height;
    jar.label.pos.y=jar.height+1.02;
    jar.label.hidden=Boolean(sel && sel!==jar.user.id);
    jar.label.set(jar.user.name.split(' ')[0]+'<small>'+ctx.fmt(jar.count)+'</small>',sel===jar.user.id?'on':'');
  }
  // Highlight only the selected person's relationships at this point in time.
  for(const {a,b,line} of connections) {
    const peer = a.user.id===sel ? b : b.user.id===sel ? a : null;
    line.visible=Boolean(peer?.shared);
    if(line.visible) line.material.opacity=.14+.65*Math.sqrt(peer.shared/Math.max(1,byId.get(sel).count));
  }
  instances.instanceMatrix.needsUpdate=true;
  if(instances.instanceColor) instances.instanceColor.needsUpdate=true;
  previousDay=day;
}

function tick(dt) {
  time+=dt;
  if(!landing.size) return;
  for(const [bead,fall] of landing) {
    const progress=Math.min(1,(time-fall.start)/.48);
    put(bead,fall.from*(1-progress*progress));
    if(progress===1) landing.delete(bead);
  }
  instances.instanceMatrix.needsUpdate=true;
}

function panel({su}) {
  const jar=su && byId.get(su.id);
  const note=t('每颗珠子代表一条已看过的记录，颜色对应记录类型。','Each bead is one record a person has seen. Its colour identifies the record type.');
  const headline=jar?su.name:t('全公司','Everyone');
  const breakdown=ctx.FAMILY.map((f,i)=>jar?jar.counts[i]:towers.reduce((sum,j)=>sum+j.counts[i],0));
  const total=breakdown.reduce((a,b)=>a+b,0);
  const rows=ctx.FAMILY.map((family,i)=>`<div class="orb-type"><i style="background:${ctx.css(family.color)}"></i><span>${family.name}</span><b>${ctx.fmt(breakdown[i])}</b></div>`).join('');
  const bands=ctx.FAMILY.map((f,i)=>breakdown[i]?`<i style="flex:${breakdown[i]};background:${ctx.css(f.color)}"></i>`:'').join('');
  let h=`<div class="orb-metrics"><h3>${headline}</h3><strong>${ctx.fmt(total)}</strong><span>${t('颗记忆珠','memory beads')}</span></div><p>${note}</p><div class="mix">${bands}</div>${rows}`;
  if(jar){
    h+='<h4>'+t('共同看过的记录','Records seen by both')+'</h4>'+towers.filter(j=>j!==jar && j.shared).sort((a,b)=>b.shared-a.shared).slice(0,4).map(j=>ctx.fact(j.user.name,ctx.fmt(j.shared))).join('');
    h+='<p class="hint">'+t('选择「全公司」返回环形总览。','Select Everyone to return to the full orbit.')+'</p>';
  }else h+='<p class="hint">'+t('同一条记录可出现在多个人的罐中。点击容器近看，或回放日期观看新珠落入。','A shared record can appear in several jars. Select a jar for a closer look, or replay the timeline to see new beads arrive.')+'</p>';
  return h;
}

export default {
  name:t('记忆球塔','Memory orbs'),theme:'dark',still:true,camera:overview,build,update,tick,panel,
  memberCounts:()=>ctx.users.map(u=>byId.get(u.id).count),
  focusCamera(id) {
    const jar=byId.get(id);
    if(!jar) return overview;
    return {t:[jar.x,jar.height*.48,jar.z],r:Math.max(12,jar.height*2.15),
      th:Math.atan2(jar.x,jar.z),ph:1.24,fov:37};
  }
};
