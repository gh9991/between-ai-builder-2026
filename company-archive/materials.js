// Optical glass uses angle-dependent highlights, keeping records inside readable.
import * as T from './vendor/three.module.js';

export function archiveGlass() {
  return new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.FrontSide,
    vertexShader: `
      varying vec3 normalV, eye;
      void main(){
        vec4 v = modelViewMatrix * vec4(position, 1.);
        normalV = normalize(normalMatrix * normal); eye = -v.xyz;
        gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: `
      varying vec3 normalV, eye;
      void main(){
        vec3 n = normalize(normalV);
        float edge = pow(1. - max(dot(n, normalize(eye)), 0.), 2.8);
        float reflection = pow(max(dot(n, normalize(vec3(-.75,.16,.65))), 0.), 85.);
        float foil = pow(max(dot(n, normalize(vec3(.85,-.1,.5))), 0.), 140.);
        vec3 rgb = mix(vec3(.08,.31,.50), vec3(.55,.92,1.), edge);
        rgb += reflection * vec3(.34,.57,.72) + foil * vec3(.75,.54,.32);
        gl_FragColor = vec4(rgb, .07 + .60*edge + .38*reflection + .40*foil);
      }`
  });
}

export function metal(color) {
  return new T.MeshStandardMaterial({color, metalness:.47, roughness:.36});
}

function cylinder(parent, radius, bottom, height, y, material) {
  const mesh = new T.Mesh(new T.CylinderGeometry(radius, bottom, height, 96), material);
  mesh.position.y = y;
  parent.add(mesh);
  return mesh;
}

export function instrumentBase(group, radius, face, rim) {
  cylinder(group, radius, radius*.985, .28, -.18, metal(0x223544));
  const plate = cylinder(group, radius*.997, radius, .055, -.025, metal(face));
  plate.receiveShadow = true;
  const lines = [];
  for (let i=0;i<120;i++) {
    const a=i*Math.PI/60, end=radius*.975, start=end-radius*(i%5===0?.022:.009);
    lines.push(Math.cos(a)*start,.007,Math.sin(a)*start,Math.cos(a)*end,.007,Math.sin(a)*end);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(lines,3));
  group.add(new T.LineSegments(geo,new T.LineBasicMaterial({color:rim,transparent:true,opacity:.43})));
  return plate;
}

export function archiveVessel(group, radius, height) {
  const base = .54, r=radius+.52;
  const shell = new T.Mesh(new T.CylinderGeometry(r,r,height,96,1,true), archiveGlass());
  shell.position.y=base+height/2;
  group.add(shell);
  cylinder(group,r+.18,r+.35,.30,base-.23,metal(0x273e50));
  cylinder(group,r+.12,r+.12,.06,base-.045,metal(0x87775f));
  const caustic = luminousDisc(r*2.0,[[0,'#5ed5ec'],[.20,'#194a78'],[.49,'#446f97'],[.55,'#223e62'],[1,'rgba(0,0,0,0)']]);
  caustic.position.y=.032; group.add(caustic);
  const lens = luminousDisc(r,[[0,'#fff0be'],[.06,'#f2c38d'],[.19,'#5396ae'],[.48,'#133852'],[.85,'#204764'],[.98,'#88cef5'],[1,'rgba(0,0,0,0)']]);
  lens.position.y=base+.012; group.add(lens);
  for(const y of [base,base+height]){
    const rim=new T.Mesh(new T.TorusGeometry(r,.040,10,112),metal(0xc6daec));
    rim.rotation.x=Math.PI/2; rim.position.y=y; group.add(rim);
  }
  const glow=new T.Mesh(new T.CircleGeometry(r,96),new T.MeshBasicMaterial({color:0x3684ae,transparent:true,opacity:.24,depthWrite:false}));
  glow.rotation.x=-Math.PI/2;glow.position.y=base;group.add(glow);
}

// Architectural plinth, with a bevel that catches the key light at orbit angles.
export function projectFooting(group, width) {
  const footing = new T.Mesh(new T.BoxGeometry(width+.7,.18,width+.7),metal(0x283d50));
  footing.position.y=.01; group.add(footing);
}

export function facadeLines(geo, width, height, material) {
  const points=[];
  for(const quarter of [-.25,0,.25]){
    const u=width*quarter, half=width/2+.004;
    for(const side of [-half,half]) points.push(u,-height/2,side,u,height/2,side,side,-height/2,u,side,height/2,u);
  }
  const mullions=new T.BufferGeometry();
  mullions.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geo.add(new T.LineSegments(mullions,material));
}

// A local studio light rig reflected by glass, brass and brushed aluminium.
export function studioEnvironment(renderer) {
  const canvas=document.createElement('canvas');
  canvas.width=512; canvas.height=256;
  const ctx=canvas.getContext('2d'), sky=ctx.createLinearGradient(0,0,0,256);
  sky.addColorStop(0,'#455d81'); sky.addColorStop(.52,'#142033'); sky.addColorStop(1,'#182c38');
  ctx.fillStyle=sky; ctx.fillRect(0,0,512,256);
  for (const [x,y,w,h,color] of [[20,48,112,22,'#b7eaff'],[188,35,21,110,'#fff0ce'],
    [327,64,82,18,'#b8d6ff'],[438,15,12,130,'#98cfea']]) {
    ctx.fillStyle=color; ctx.fillRect(x,y,w,h);
  }
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace; texture.mapping=T.EquirectangularReflectionMapping;
  const generator=new T.PMREMGenerator(renderer), baked=generator.fromEquirectangular(texture);
  texture.dispose(); generator.dispose();
  return baked.texture;
}

export function luminousDisc(radius, stops) {
  const canvas=document.createElement('canvas'); canvas.width=canvas.height=256;
  const ctx=canvas.getContext('2d'),gradient=ctx.createRadialGradient(128,128,0,128,128,128);
  for (const [at,color] of stops) gradient.addColorStop(at,color);
  ctx.fillStyle=gradient; ctx.fillRect(0,0,256,256);
  const map=new T.CanvasTexture(canvas); map.colorSpace=T.SRGBColorSpace;
  const disc=new T.Mesh(new T.PlaneGeometry(radius*2,radius*2),new T.MeshBasicMaterial({
    map,transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false
  }));
  disc.rotation.x=-Math.PI/2;
  return disc;
}

let stock;
export function paperGrain() {
  if (stock) return stock;
  const canvas=document.createElement('canvas'); canvas.width=canvas.height=128;
  const context=canvas.getContext('2d'), pixels=context.createImageData(128,128);
  let seed=37;
  for(let i=0;i<pixels.data.length;i+=4) {
    seed = (Math.imul(1664525,seed) + 1013904223) >>> 0;
    const value=230+(seed>>>27)*.78;
    pixels.data.set([value,value,value,255],i);
  }
  context.putImageData(pixels,0,0);
  stock=new T.CanvasTexture(canvas);stock.wrapS=stock.wrapT=T.RepeatWrapping;
  stock.repeat.set(3,3);stock.colorSpace=T.SRGBColorSpace;
  return stock;
}
