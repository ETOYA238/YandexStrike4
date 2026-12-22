import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";

const $=id=>document.getElementById(id), overlay=$("overlay"),hud=$("hud"),statusEl=$("connectStatus"),nameInput=$("nickname"),mapSelect=$("mapSelect");
const scene=new THREE.Scene();scene.background=new THREE.Color(0x9aabb5);scene.fog=new THREE.Fog(0x9aabb5,30,92);
const camera=new THREE.PerspectiveCamera(76,innerWidth/innerHeight,.1,180);
const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:"high-performance"});renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=true;renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;renderer.useLegacyLights=false;document.body.appendChild(renderer.domElement);
// Procedural studio-like cube environment gives physically based materials soft reflections.
function makeEnvironment(){const faces=[];for(let i=0;i<6;i++){const c=document.createElement("canvas");c.width=c.height=256;const x=c.getContext("2d");const g=x.createLinearGradient(0,0,0,256);g.addColorStop(0,"#a9bbc6");g.addColorStop(.48,"#647985");g.addColorStop(1,"#26343c");x.fillStyle=g;x.fillRect(0,0,256,256);x.fillStyle="rgba(255,244,218,.7)";x.fillRect(35+(i*29)%130,38,72,8);x.fillStyle="rgba(210,229,238,.32)";x.fillRect(18,112,220,3);faces.push(c)}const cube=new THREE.CubeTexture(faces);cube.needsUpdate=true;cube.colorSpace=THREE.SRGBColorSpace;return cube;}
scene.environment=makeEnvironment();scene.environmentIntensity=.68;
scene.add(new THREE.HemisphereLight(0xdce9f2,0x55504a,2.0));const ambient=new THREE.AmbientLight(0xffffff,.42);scene.add(ambient);const fillLight=new THREE.DirectionalLight(0xb9d2e3,.85);fillLight.position.set(22,12,-18);scene.add(fillLight);const sun=new THREE.DirectionalLight(0xffe2bd,2.35);sun.position.set(-18,32,14);sun.castShadow=true;sun.intensity=2.0;sun.shadow.mapSize.set(4096,4096);sun.shadow.bias=-0.00008;sun.shadow.normalBias=.022;sun.shadow.radius=5;sun.shadow.camera.left=-42;sun.shadow.camera.right=42;sun.shadow.camera.top=42;sun.shadow.camera.bottom=-42;sun.shadow.camera.near=1;sun.shadow.camera.far=90;scene.add(sun);
const mat=(color,roughness=.78,metalness=0)=>new THREE.MeshStandardMaterial({color,roughness,metalness,side:THREE.DoubleSide});
// Fine procedural surface relief adds texture to concrete and metal without external assets.
function makeBumpTexture(){const c=document.createElement("canvas");c.width=c.height=512;const x=c.getContext("2d");x.fillStyle="#888";x.fillRect(0,0,512,512);for(let i=0;i<26000;i++){const v=105+Math.random()*65;x.fillStyle=`rgb(${v},${v},${v})`;const w=Math.random()*3+.4;x.fillRect(Math.random()*512,Math.random()*512,w,w)}const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(2,2);return t;}
const surfaceBump=makeBumpTexture();
// Procedural concrete albedo: mottling, vertical water stains and hairline cracks.
function makeConcreteTexture(){const c=document.createElement("canvas");c.width=c.height=1024;const x=c.getContext("2d");x.fillStyle="#858783";x.fillRect(0,0,1024,1024);for(let i=0;i<52000;i++){const v=65+Math.random()*165;x.fillStyle=`rgba(${v},${v},${v},${.025+Math.random()*.11})`;const r=Math.random()*4+.35;x.fillRect(Math.random()*1024,Math.random()*1024,r,r)}for(let i=0;i<95;i++){const px=Math.random()*1024,w=5+Math.random()*28;x.fillStyle=`rgba(35,42,42,${.018+Math.random()*.045})`;x.fillRect(px,0,w,1024)}for(let i=0;i<46;i++){const px=Math.random()*1024;x.strokeStyle=`rgba(24,30,31,${.05+Math.random()*.12})`;x.lineWidth=1+Math.random()*5;x.beginPath();x.moveTo(px,0);x.bezierCurveTo(px-24,230,px+30,480,px+(Math.random()-.5)*70,1024);x.stroke()}for(let i=0;i<52;i++){let px=Math.random()*1024,py=Math.random()*1024;x.strokeStyle="rgba(25,29,30,.2)";x.lineWidth=.8;x.beginPath();x.moveTo(px,py);x.lineTo(px+(Math.random()-.5)*32,py+Math.random()*45);x.lineTo(px+(Math.random()-.5)*48,py+Math.random()*82);x.stroke()}const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=Math.min(12,renderer.capabilities.getMaxAnisotropy());return t;}
const concreteTexture=makeConcreteTexture();
const materials={concrete:mat(0x59636a),dark:mat(0x202a32,.45,.5),metal:mat(0x697984,.38,.72),rust:mat(0x704b35,.8,.2),sand:mat(0xb69b6b),crate:mat(0x62523b),glass: new THREE.MeshStandardMaterial({color:0x38596b,roughness:.2,metalness:.35,transparent:true,opacity:.65})};
let world=new THREE.Group();scene.add(world);let obstacles=[];let currentMap="urban";
function mesh(geo,material,parent=world){const o=new THREE.Mesh(geo,material);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;}
function block(x,y,z,sx,sy,sz,color=0x697984,collision=true){const map=concreteTexture.clone();map.needsUpdate=true;map.repeat.set(Math.max(1,sx/3),Math.max(1,sy/3));const bump=surfaceBump.clone();bump.needsUpdate=true;bump.repeat.copy(map.repeat);const m=mat(color,.92,.015);m.map=map;m.bumpMap=bump;m.bumpScale=.075;m.roughnessMap=bump;m.roughness=.94;m.envMapIntensity=.38;m.color.multiplyScalar(.88);const o=mesh(new THREE.BoxGeometry(sx,sy,sz),m);o.position.set(x,y,z);if(collision)obstacles.push({x,z,sx,sz});return o;}
function groundTexture(base,mark){const c=document.createElement("canvas");c.width=c.height=2048;const ctx=c.getContext("2d");ctx.fillStyle=base;ctx.fillRect(0,0,c.width,c.height);for(let i=0;i<190000;i++){const v=Math.random()*34-17,a=.025+Math.random()*.065;ctx.fillStyle=v>0?`rgba(255,255,255,${a})`:`rgba(0,0,0,${a})`;const r=.5+Math.random()*2.2;ctx.fillRect(Math.random()*c.width,Math.random()*c.height,r,r)}for(let i=0;i<110;i++){const x=Math.random()*2048,y=Math.random()*2048,r=12+Math.random()*90;const g=ctx.createRadialGradient(x,y,1,x,y,r);g.addColorStop(0,"rgba(15,20,20,.075)");g.addColorStop(1,"rgba(15,20,20,0)");ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2)}ctx.strokeStyle=mark;ctx.globalAlpha=.055;ctx.lineWidth=1.5;for(let i=0;i<16;i++){ctx.strokeRect(i*128,0,128,c.height);ctx.beginPath();ctx.moveTo(0,i*128);ctx.lineTo(c.width,i*128);ctx.stroke()}const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(8,8);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=Math.min(16,renderer.capabilities.getMaxAnisotropy());t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;return t;}
function makeCrate(x,z,size=2){const g=new THREE.Group();g.position.set(x,size/2,z);const b=mesh(new THREE.BoxGeometry(size,size,size),materials.crate,g);const edge=mat(0x9b8054,.8);for(let i=-1;i<=1;i++){const rail=mesh(new THREE.BoxGeometry(size+.04,.08,.08),edge,g);rail.position.set(0,i*size*.34,size/2+.045);const rail2=mesh(new THREE.BoxGeometry(.08,.08,size+.04),edge,g);rail2.position.set(i*size*.34,0,size/2+.045)}world.add(g);obstacles.push({x,z,sx:size,sz:size});}
function makeLamp(x,z){const pole=mesh(new THREE.CylinderGeometry(.07,.1,5,8),materials.dark);pole.position.set(x,2.5,z);const head=mesh(new THREE.BoxGeometry(.65,.16,.3),mat(0x303a42,.3,.5));head.position.set(x,5,z);const light=new THREE.PointLight(0xffd49a,18,13,2);light.position.set(x,4.7,z);world.add(light);}
function buildMap(id){scene.remove(world);world=new THREE.Group();scene.add(world);obstacles=[];currentMap=id;
 const configs={urban:{bg:0x9aaab3,fog:0x9aaab3,floor:"#747d80",grid:"#a0aaab"},desert:{bg:0xc2a77e,fog:0xc2a77e,floor:"#a88e62",grid:"#d0b98f"},hangar:{bg:0x687b86,fog:0x687b86,floor:"#3d484e",grid:"#64757b"}};const c=configs[id]||configs.urban;scene.background.setHex(c.bg);scene.fog.color.setHex(c.fog);scene.fog.near=id==="hangar"?34:27;scene.fog.far=id==="hangar"?105:84;
 const floor=mesh(new THREE.PlaneGeometry(110,110),new THREE.MeshStandardMaterial({map:groundTexture(c.floor,c.grid),bumpMap:surfaceBump,bumpScale:.028,roughnessMap:surfaceBump,roughness:.96,metalness:.006,envMapIntensity:.16}));floor.rotation.x=-Math.PI/2;floor.position.y=-.04;floor.receiveShadow=true;
 // Distant skyline silhouettes and soft atmospheric haze make the arena feel less like a flat box.
 const skylineMat=new THREE.MeshStandardMaterial({color:id==="desert"?0x75634e:0x303d45,roughness:1});
 for(let i=0;i<18;i++){const h=5+Math.random()*12,w=3+Math.random()*5;const tower=mesh(new THREE.BoxGeometry(w,h,2.5),skylineMat);const a=(i/18)*Math.PI*2;tower.position.set(Math.cos(a)*57,h/2-1,Math.sin(a)*57);tower.receiveShadow=true;}

 if(id==="urban"){
  for(let i=-2;i<=2;i++){block(i*8,1.8,-19,5.5,3.6,2.4,0x4e5b64);block(i*8,1.8,19,5.5,3.6,2.4,0x4e5b64)}block(-19,2,0,2.5,4,13,0x56636a);block(19,2,0,2.5,4,13,0x56636a);
  for(const [x,z] of [[-8,-8],[8,-8],[-8,8],[8,8],[0,0]]){makeCrate(x,z,2.1);}
  for(const [x,z] of [[-14,-12],[14,-12],[-14,12],[14,12]]){const b=block(x,1.4,z,3.5,2.8,3,0x667078);const stripe=mesh(new THREE.BoxGeometry(3.55,.18,.04),mat(0xd0a44c),world);stripe.position.set(x,1.2,z+1.53)}
  makeLamp(-13,-3);makeLamp(13,3);
 }else if(id==="desert"){
  for(let i=-2;i<=2;i++){block(i*9,2,-22,7,4,2,0x9b815b);block(i*9,2,22,7,4,2,0x9b815b)}block(-22,2,0,2,4,17,0x8c7655);block(22,2,0,2,4,17,0x8c7655);
  for(const [x,z] of [[-10,-9],[10,-9],[-10,9],[10,9],[0,0],[-16,0],[16,0]])makeCrate(x,z,2.4);
  for(const [x,z] of [[-15,-15],[15,-15],[-15,15],[15,15]]){const rock=mesh(new THREE.DodecahedronGeometry(2,0),mat(0x88785f));rock.position.set(x,.9,z);rock.scale.y=.7;obstacles.push({x,z,sx:2.5,sz:2.5})}
 }else{
  block(0,4,-25,48,8,2,0x3e4b54);block(0,4,25,48,8,2,0x3e4b54);block(-24,4,0,2,8,50,0x3e4b54);block(24,4,0,2,8,50,0x3e4b54);
  for(const x of [-16,-8,0,8,16]){const p=mesh(new THREE.CylinderGeometry(.45,.55,8,10),materials.metal);p.position.set(x,4,-16);const p2=mesh(new THREE.CylinderGeometry(.45,.55,8,10),materials.metal);p2.position.set(x,4,16);obstacles.push({x,z:-16,sx:1.3,sz:1.3},{x,z:16,sx:1.3,sz:1.3})}
  for(const [x,z] of [[-12,-6],[12,-6],[-12,6],[12,6],[0,0]])makeCrate(x,z,2.5);
  for(const x of [-18,18]){const cont=block(x,1.5,0,4,3,12,0x435d6b);for(let z=-5;z<=5;z+=1.2){const rib=mesh(new THREE.BoxGeometry(.08,2.8,.08),mat(0x81919a,.5,.5));rib.position.set(x+2.03,1.5,z)}}
 }
 // boundary cover and small environmental details
 for(let i=-2;i<=2;i++){const bx=i*9;const bollard=mesh(new THREE.CylinderGeometry(.12,.16,.8,8),mat(0x303b40));bollard.position.set(bx,.4,27);}
 // Clean arena floor: curbs, restrained road markings and wall trim.
 const curbMat=mat(id==="desert"?0x806d50:0x303b42,.92),lineMat=new THREE.MeshStandardMaterial({color:id==="desert"?0xd4b777:0xd5b66e,roughness:.8});
 for(const side of [-1,1]){const curb=mesh(new THREE.BoxGeometry(1.1,.18,48),curbMat);curb.position.set(side*22.4,.09,0);}
 for(let z=-20;z<=20;z+=5){const dash=mesh(new THREE.BoxGeometry(.13,.012,2.1),lineMat);dash.position.set(0,.018,z);}
 // Environmental dressing: wall seams, metal braces, weathered warning stripes and wet patches.
 const trimMat=mat(id==="desert"?0x786447:0x26343b,.58,.48),edgeMat=mat(id==="desert"?0xc0a16c:0x87949a,.48,.42);
 for(let i=-2;i<=2;i++){const x=i*8.7;for(const z of [-20.18,20.18]){const seam=mesh(new THREE.BoxGeometry(.055,3.55,.035),trimMat);seam.position.set(x,1.8,z);const cap=mesh(new THREE.BoxGeometry(5.35,.09,.07),edgeMat);cap.position.set(x,3.62,z);}}
 for(let i=0;i<18;i++){const x=(Math.random()-.5)*39,z=(Math.random()-.5)*39;if(obstacles.some(o=>Math.abs(x-o.x)<o.sx/2+1.2&&Math.abs(z-o.z)<o.sz/2+1.2))continue;const radius=.35+Math.random()*.9;const puddle=new THREE.Mesh(new THREE.CircleGeometry(radius,18),new THREE.MeshStandardMaterial({color:0x263b43,roughness:.22,metalness:.22,transparent:true,opacity:.22,depthWrite:false}));puddle.rotation.x=-Math.PI/2;puddle.position.set(x,.006,z);puddle.scale.set(1.4,.65,1);world.add(puddle);}
 // Solid arena perimeter: collision bounds are enforced in blocked() on every movement axis.
 const boundaryMat=new THREE.MeshStandardMaterial({color:id==="desert"?0x806b4e:0x39464d,roughness:.95});
 for(const [x,z,sx,sz] of [[0,-24.1,48.2,.7],[0,24.1,48.2,.7],[-24.1,0,.7,48.2],[24.1,0,.7,48.2]]){const wall=mesh(new THREE.BoxGeometry(sx,5,sz),boundaryMat);wall.position.set(x,2.5,z);wall.castShadow=true;}
}

const me={id:null,x:0,z:13,yaw:0,pitch:0,hp:100,score:0};let jumpY=0,jumpVelocity=0;const remote=new Map(),keys={};let ws=null,active=false,lastMove=0;
const weapons={pistol:{label:"PISTOL",mag:12,reserve:60,rate:330,reload:950},rifle:{label:"ASSAULT RIFLE",mag:30,reserve:120,rate:105,reload:1450},shotgun:{label:"SHOTGUN",mag:6,reserve:36,rate:720,reload:1700},awp:{label:"AWP",mag:5,reserve:25,rate:1250,reload:2200}};
let currentWeapon=null,ownedWeapons=new Set(),ammo={pistol:0,rifle:0,shotgun:0,awp:0},reserve={pistol:0,rifle:0,shotgun:0,awp:0},lastShot=0,reloading=false,reloadToken=0,walkPhase=0,fireHeld=false,scopeHeld=false,normalFov=76;
let sensitivity=Number(localStorage.getItem("ys_sensitivity")||2.2),stamina=100,crouchLocked=false,cameraHeight=1.65,settingsOpen=false;
let crouchPressTimes=[],fatigueUntil=0;
const settingsOverlay=$("settingsOverlay"),sensitivityInput=$("sensitivity"),sensitivityValue=$("sensitivityValue");
const gunGroup=new THREE.Group();camera.add(gunGroup);scene.add(camera);const gunParts=[];
function addGun(geo,material,x,y,z,rx=0,ry=0,rz=0){const o=new THREE.Mesh(geo,material);o.position.set(x,y,z);o.rotation.set(rx,ry,rz);o.castShadow=true;gunGroup.add(o);return o;}
function buildGun(){while(gunGroup.children.length)gunGroup.remove(gunGroup.children[0]);const steel=mat(0x27323a,.28,.8),black=mat(0x111820,.45,.35),poly=mat(0x252b2e,.85),brass=mat(0xb18a43,.35,.7),glass=mat(0x142d3a,.12,.65);
 if(currentWeapon==="pistol"){
  addGun(new THREE.BoxGeometry(.17,.17,.48),steel,.24,-.17,-.55);addGun(new THREE.BoxGeometry(.14,.25,.18),poly,.25,-.36,-.45);addGun(new THREE.BoxGeometry(.11,.08,.18),black,.24,-.08,-.54);addGun(new THREE.CylinderGeometry(.048,.048,.12,16),black,.24,-.16,-.81,Math.PI/2);addGun(new THREE.BoxGeometry(.035,.035,.28),brass,.24,-.075,-.57);
 }else if(currentWeapon==="rifle"){
  addGun(new THREE.BoxGeometry(.18,.19,.72),steel,.23,-.18,-.66);addGun(new THREE.BoxGeometry(.13,.28,.2),poly,.25,-.38,-.46);addGun(new THREE.BoxGeometry(.09,.25,.12),black,.24,-.38,-.78);addGun(new THREE.BoxGeometry(.11,.09,.3),poly,.23,-.04,-.56);addGun(new THREE.BoxGeometry(.065,.065,.5),steel,.23,-.15,-1.13);addGun(new THREE.CylinderGeometry(.055,.055,.1,12),black,.23,-.15,-1.39,Math.PI/2);addGun(new THREE.BoxGeometry(.08,.16,.2),black,.23,-.03,-.74);addGun(new THREE.BoxGeometry(.12,.06,.17),glass,.23,.015,-.63);addGun(new THREE.BoxGeometry(.13,.25,.13),poly,.23,-.38,-.63);addGun(new THREE.BoxGeometry(.08,.13,.22),black,.23,-.31,-.98);addGun(new THREE.BoxGeometry(.045,.045,.56),black,.23,.045,-.69);addGun(new THREE.BoxGeometry(.07,.12,.25),poly,.23,-.31,-.25);addGun(new THREE.BoxGeometry(.07,.08,.28),steel,.23,-.08,-.92);
 }else if(currentWeapon==="awp"){
  const wood=mat(0x55402d,.82),scope=mat(0x101a22,.22,.7);
  addGun(new THREE.BoxGeometry(.19,.2,1.02),steel,.23,-.18,-.76); // receiver
  addGun(new THREE.BoxGeometry(.15,.24,.34),wood,.24,-.35,-.49); // grip
  addGun(new THREE.BoxGeometry(.16,.12,.58),wood,.23,-.28,-1.05); // stock
  addGun(new THREE.CylinderGeometry(.035,.035,1.12,16),steel,.23,-.13,-1.62,Math.PI/2); // long barrel
  addGun(new THREE.CylinderGeometry(.075,.075,.16,18),black,.23,-.13,-2.2,Math.PI/2); // muzzle
  addGun(new THREE.BoxGeometry(.09,.28,.13),black,.23,-.39,-.82); // magazine
  addGun(new THREE.CylinderGeometry(.095,.095,.46,18),scope,.23,.06,-.88,Math.PI/2); // optic tube
  addGun(new THREE.CylinderGeometry(.12,.12,.09,18),steel,.23,.06,-.88,Math.PI/2);
  addGun(new THREE.CylinderGeometry(.11,.11,.08,18),black,.23,.06,-1.12,Math.PI/2);
  addGun(new THREE.BoxGeometry(.055,.055,.23),steel,.23,.16,-.88);
 }else if(!currentWeapon){
  gunGroup.position.set(.57,-.35,-.48);return;
 }else{
  addGun(new THREE.BoxGeometry(.2,.2,.77),steel,.23,-.18,-.67);addGun(new THREE.BoxGeometry(.14,.28,.2),poly,.25,-.39,-.45);addGun(new THREE.CylinderGeometry(.075,.075,.72,16),black,.23,-.13,-1.12,Math.PI/2);addGun(new THREE.CylinderGeometry(.09,.09,.12,16),steel,.23,-.13,-1.47,Math.PI/2);addGun(new THREE.BoxGeometry(.14,.1,.38),poly,.23,-.03,-.67);addGun(new THREE.BoxGeometry(.1,.06,.18),brass,.23,-.03,-.53);
 }
 gunGroup.position.set(.57,-.35,-.48);gunGroup.rotation.set(0,0,0);
}
function updateWeaponHud(){$("weaponName").textContent=currentWeapon?weapons[currentWeapon].label:"NO WEAPON";$ ("ammo").textContent=currentWeapon?`${ammo[currentWeapon]} / ${reserve[currentWeapon]}`:"ВЫБЕРИ ОРУЖИЕ В МАГАЗИНЕ (B)";}
function updateScopeHud(){hud.classList.toggle("awp-equipped",currentWeapon==="awp");hud.classList.toggle("scoped",currentWeapon==="awp"&&scopeHeld);$("awpScope").setAttribute("aria-hidden",String(!(currentWeapon==="awp"&&scopeHeld)));}
function setScope(enabled){scopeHeld=Boolean(enabled&&currentWeapon==="awp"&&active&&document.pointerLockElement===renderer.domElement);camera.fov=scopeHeld?18:normalFov;camera.updateProjectionMatrix();updateScopeHud();}
function switchWeapon(id){if(!weapons[id]||!ownedWeapons.has(id)||reloading)return;currentWeapon=id;setScope(false);updateWeaponHud();buildGun();}
function toggleShop(force){const panel=$("shopOverlay");if(!panel)return;const show=typeof force==="boolean"?force:panel.classList.contains("hidden");panel.classList.toggle("hidden",!show);if(show){fireHeld=false;setScope(false);if(document.pointerLockElement===renderer.domElement)document.exitPointerLock?.()}else if(active)renderer.domElement.requestPointerLock?.()}
document.querySelectorAll("[data-shop-weapon]").forEach(btn=>btn.addEventListener("click",()=>{const id=btn.dataset.shopWeapon;if(!weapons[id])return;ownedWeapons.add(id);if(ammo[id]===0){ammo[id]=weapons[id].mag;reserve[id]=weapons[id].reserve}switchWeapon(id);toggleShop(false);feed("ПРЕДМЕТ ПОЛУЧЕН: "+weapons[id].label)}));
function reload(){if(!currentWeapon||reloading||ammo[currentWeapon]===weapons[currentWeapon].mag||reserve[currentWeapon]<=0)return;reloading=true;const token=++reloadToken,weapon=currentWeapon;feed("ПЕРЕЗАРЯДКА…");gunGroup.rotation.z=-.35;setTimeout(()=>{if(token!==reloadToken)return;const need=weapons[weapon].mag-ammo[weapon],take=Math.min(need,reserve[weapon]);ammo[weapon]+=take;reserve[weapon]-=take;reloading=false;gunGroup.rotation.z=0;updateWeaponHud();if(ammo[weapon]===0&&reserve[weapon]===0)feed("НЕТ ПАТРОНОВ")},weapons[weapon].reload);}
function muzzleFlash(){const light=new THREE.PointLight(0xffc46a,7,5,2);light.position.set(.25,-.18,-1.45);camera.add(light);const flash=new THREE.Mesh(new THREE.ConeGeometry(.12,.36,8),new THREE.MeshBasicMaterial({color:0xffd58b,transparent:true,opacity:.9}));flash.position.copy(light.position);flash.rotation.x=-Math.PI/2;camera.add(flash);setTimeout(()=>{camera.remove(light);camera.remove(flash);light.dispose();flash.geometry.dispose();flash.material.dispose()},65);}
const effects=[];function tracer(from,to,color=0xffd18a){const d=new THREE.Vector3().subVectors(to,from),len=d.length();if(len<.1)return;const o=new THREE.Mesh(new THREE.CylinderGeometry(.018,.018,len,5),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.9}));o.position.copy(from).add(to).multiplyScalar(.5);o.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());scene.add(o);effects.push({obj:o,life:.085,max:.085});}
function impact(point){const s=new THREE.Mesh(new THREE.SphereGeometry(.09,7,6),new THREE.MeshBasicMaterial({color:0xffd28a}));s.position.copy(point);scene.add(s);effects.push({obj:s,life:.16,max:.16});}
let audioContext=null;
function playGunshot(weapon){
 try{
  const AudioCtx=window.AudioContext||window.webkitAudioContext;if(!AudioCtx)return;
  if(!audioContext)audioContext=new AudioCtx();
  if(audioContext.state==="suspended")audioContext.resume();
  const ctx=audioContext,now=ctx.currentTime;
  // Each weapon has its own transient, noise spectrum, pitch and decay.
  const profiles={
   pistol:{noise:.075,cutoff:5200,tail:1450,body:138,drop:42,level:.58,echo:0},
   rifle:{noise:.105,cutoff:3900,tail:900,body:94,drop:34,level:.72,echo:0},
   shotgun:{noise:.235,cutoff:1850,tail:520,body:62,drop:25,level:1.0,echo:.055},
   awp:{noise:.285,cutoff:2450,tail:680,body:52,drop:22,level:1.08,echo:.095}
  };
  const p=profiles[weapon]||profiles.rifle;
  const buffer=ctx.createBuffer(1,Math.floor(ctx.sampleRate*p.noise),ctx.sampleRate);
  const data=buffer.getChannelData(0);
  for(let i=0;i<data.length;i++){
   const t=i/data.length;
   const envelope=Math.pow(1-t,weapon==="awp"?.72:weapon==="shotgun"?.9:1.8);
   data[i]=(Math.random()*2-1)*envelope;
  }
  const src=ctx.createBufferSource();src.buffer=buffer;
  const filter=ctx.createBiquadFilter();filter.type="lowpass";
  filter.frequency.setValueAtTime(p.cutoff,now);
  filter.frequency.exponentialRampToValueAtTime(p.tail,now+p.noise);
  const noiseGain=ctx.createGain();noiseGain.gain.setValueAtTime(p.level,now);
  noiseGain.gain.exponentialRampToValueAtTime(.001,now+p.noise);
  src.connect(filter).connect(noiseGain).connect(ctx.destination);src.start(now);src.stop(now+p.noise);
  // Low-frequency weapon body gives the shotgun and AWP a heavier report.
  const osc=ctx.createOscillator(),bodyGain=ctx.createGain();
  osc.type=weapon==="pistol"?"triangle":"sine";
  osc.frequency.setValueAtTime(p.body,now);
  osc.frequency.exponentialRampToValueAtTime(p.drop,now+(weapon==="pistol"?.065:.19));
  bodyGain.gain.setValueAtTime(p.level*(weapon==="pistol"?.20:.42),now);
  bodyGain.gain.exponentialRampToValueAtTime(.001,now+(weapon==="pistol"?.085:.22));
  osc.connect(bodyGain).connect(ctx.destination);osc.start(now);osc.stop(now+.23);
  // A short, quieter delayed reflection distinguishes the two heavy weapons.
  if(p.echo){
   const echo=ctx.createGain();echo.gain.setValueAtTime(.001,now);echo.gain.setValueAtTime(p.echo,now+.045);echo.gain.exponentialRampToValueAtTime(.001,now+.32);
   const echoOsc=ctx.createOscillator();echoOsc.type="sine";echoOsc.frequency.setValueAtTime(p.body*.72,now+.045);echoOsc.frequency.exponentialRampToValueAtTime(30,now+.29);
   echoOsc.connect(echo).connect(ctx.destination);echoOsc.start(now+.045);echoOsc.stop(now+.31);
  }
 }catch(_){/* Audio is optional; gameplay must continue if unavailable. */}
}
function shoot(){if(!active||!currentWeapon||document.pointerLockElement!==renderer.domElement)return;const w=currentWeapon,now=performance.now();if(reloading||now-lastShot<weapons[w].rate)return;lastShot=now;if(ammo[w]<=0){if(reserve[w]>0){feed("АВТОПЕРЕЗАРЯДКА…");reload()}else feed("НЕТ ПАТРОНОВ");return}ammo[w]--;updateWeaponHud();playGunshot(w);muzzleFlash();const shotYaw=me.yaw;const shotPitch=me.pitch;const dir=new THREE.Vector3(-Math.sin(shotYaw)*Math.cos(shotPitch),Math.sin(shotPitch),-Math.cos(shotYaw)*Math.cos(shotPitch)).normalize();const range=w==="awp"?70:w==="shotgun"?13:38;tracer(camera.position.clone().add(dir.clone().multiplyScalar(.8)),camera.position.clone().add(dir.clone().multiplyScalar(range)),w==="shotgun"?0xffb36b:w==="awp"?0xffe6a3:0x9beaff);send({type:"shoot",rot:shotYaw,weapon:w});if(ammo[w]===0&&reserve[w]>0){feed("МАГАЗИН ПУСТ — АВТОПЕРЕЗАРЯДКА");setTimeout(()=>{if(active&&currentWeapon===w&&ammo[w]===0)reload()},180)}}
function makeNameSprite(name){const c=document.createElement("canvas");c.width=512;c.height=96;const ctx=c.getContext("2d");ctx.fillStyle="rgba(4,12,19,.78)";ctx.fillRect(0,0,512,96);ctx.font="bold 38px Arial";ctx.textAlign="center";ctx.fillStyle="#e9f8ff";ctx.fillText(name.slice(0,16),256,62);const tex=new THREE.CanvasTexture(c);const s=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,depthWrite:false}));s.scale.set(2.1,.4,1);s.position.y=2.55;return s;}
function makeAvatar(color=0x27bce8,name="PLAYER"){
 const g=new THREE.Group(),uniform=mat(color,.7),dark=mat(0x202a32,.78),skin=mat(0xc69b7a),visor=new THREE.MeshStandardMaterial({color:0x182b35,metalness:.65,roughness:.18});
 const torso=mesh(new THREE.BoxGeometry(.62,.72,.34),uniform,g);torso.position.y=1.12;const vest=mesh(new THREE.BoxGeometry(.66,.48,.37),dark,g);vest.position.set(0,1.17,-.015);const head=mesh(new THREE.SphereGeometry(.22,16,12),skin,g);head.position.y=1.68;const helmet=mesh(new THREE.SphereGeometry(.245,16,10,0,Math.PI*2,0,Math.PI*.57),dark,g);helmet.position.y=1.79;const face=mesh(new THREE.BoxGeometry(.3,.1,.035),visor,g);face.position.set(0,1.66,-.2);
 const limbs=[];for(const side of [-1,1]){const arm=new THREE.Group();arm.position.set(side*.39,1.35,0);const a=mesh(new THREE.CapsuleGeometry(.105,.43,4,8),uniform,arm);a.position.y=-.25;g.add(arm);limbs.push(arm);const leg=new THREE.Group();leg.position.set(side*.18,.76,0);const l=mesh(new THREE.CapsuleGeometry(.13,.43,4,8),dark,leg);l.position.y=-.26;g.add(leg);limbs.push(leg);}
 g.add(makeNameSprite(name));g.userData.limbs=limbs;g.userData.torso=torso;world.add(g);return g;
}
function setRemote(p){let r=remote.get(p.id);if(!r){r={mesh:makeAvatar(0xa94e43,p.name||"PLAYER"),data:p};remote.set(p.id,r)}r.data=p;r.mesh.position.set(p.x,0,p.z);r.mesh.rotation.y=p.rot||0;}
function send(o){if(ws&&ws.readyState===1)ws.send(JSON.stringify(o));}
function connect(){const proto=location.protocol==="https:"?"wss":"ws";ws=new WebSocket(`${proto}://${location.host}`);ws.onopen=()=>{statusEl.textContent="Сервер подключён. Входим в бой…";send({type:"hello",name:nameInput.value.trim()||"Player",map:mapSelect.value});};ws.onmessage=e=>{const m=JSON.parse(e.data);
 if(m.type==="welcome"){me.id=m.id;if(Number.isFinite(m.x)&&Number.isFinite(m.z)){me.x=m.x;me.z=m.z;}buildMap(m.map||currentMap);$("mapName").textContent=(m.map||currentMap).toUpperCase();for(const p of m.players)if(p.id!==me.id)setRemote(p)}
 if(m.type==="map"){buildMap(m.map);$("mapName").textContent=m.map.toUpperCase();for(const p of remote.values())world.add(p.mesh)}
 if(m.type==="join"||m.type==="update"){if(m.player.id!==me.id)setRemote(m.player);else{me.hp=m.player.hp;me.score=m.player.score;if(Number.isFinite(m.player.x)&&Number.isFinite(m.player.z)){me.x=m.player.x;me.z=m.player.z;}$ ("hp").textContent=me.hp;$ ("score").textContent=me.score}}
 if(m.type==="leave"){const r=remote.get(m.id);if(r){world.remove(r.mesh);remote.delete(m.id)}}
 if(m.type==="hit"){if(m.target===me.id){me.hp=m.hp;$ ("hp").textContent=me.hp;feed("ПОЛУЧЕН УРОН");impact(new THREE.Vector3(me.x,1.35,me.z))}else{const target=remote.get(m.target);if(target)impact(new THREE.Vector3(target.mesh.position.x,1.35,target.mesh.position.z))}if(m.shooter===me.id){me.score=m.score;$ ("score").textContent=me.score;feed("ПОПАДАНИЕ")}}
 if(m.type==="shot"&&m.shooter!==me.id){playGunshot(m.weapon);const from=new THREE.Vector3(m.x,1.35,m.z),to=from.clone().add(new THREE.Vector3(Math.sin(m.rot),0,-Math.cos(m.rot)).multiplyScalar(m.weapon==="awp"?70:m.weapon==="shotgun"?13:24));tracer(from,to,m.weapon==="shotgun"?0xffa45b:0x8ee8ff)}
 $("online").textContent="ONLINE: "+(remote.size+1);
 };ws.onclose=()=>{if(active)feed("СЕРВЕР ОТКЛЮЧЁН")};}
function feed(t){const f=$("feed");f.textContent=t;setTimeout(()=>{if(f.textContent===t)f.textContent=""},1100)}
$("play").onclick=()=>{if(active)return;active=true;overlay.classList.add("hidden");hud.classList.remove("hidden");connect();renderer.domElement.requestPointerLock?.()};
function openSettings(){if(!active)return;settingsOpen=true;settingsOverlay.classList.remove("hidden");settingsOverlay.setAttribute("aria-hidden","false");if(document.pointerLockElement===renderer.domElement)document.exitPointerLock?.();fireHeld=false;setScope(false);}
function closeSettings(){settingsOpen=false;settingsOverlay.classList.add("hidden");settingsOverlay.setAttribute("aria-hidden","true");}
function applySensitivity(value){sensitivity=Number(value);sensitivityValue.textContent=sensitivity.toFixed(1);localStorage.setItem("ys_sensitivity",String(sensitivity));}
sensitivityInput.value=String(sensitivity);applySensitivity(sensitivity);sensitivityInput.addEventListener("input",e=>applySensitivity(e.target.value));
$("resumeGame").addEventListener("click",()=>{closeSettings();renderer.domElement.requestPointerLock?.()});
settingsOverlay.addEventListener("mousedown",e=>e.stopPropagation());
document.addEventListener("pointerlockchange",()=>{if(active&&document.pointerLockElement!==renderer.domElement){fireHeld=false;setScope(false);if(!settingsOpen)feed("ALT — ОСВОБОДИТЬ МЫШЬ · КЛИК ПО ПОЛЮ — ВЕРНУТЬ")}});
renderer.domElement.addEventListener("click",()=>{if(active&&!settingsOpen&&document.pointerLockElement!==renderer.domElement)renderer.domElement.requestPointerLock?.()});
document.addEventListener("mousemove",e=>{if(document.pointerLockElement===renderer.domElement){me.yaw-=e.movementX*(sensitivity*.001);me.pitch=Math.max(-1.25,Math.min(1.25,me.pitch-e.movementY*(sensitivity*.001)))}});
document.addEventListener("keydown",e=>{if((e.code==="ControlLeft"||e.code==="ControlRight")&&!keys[e.code]&&active&&!settingsOpen){const now=performance.now();crouchPressTimes=crouchPressTimes.filter(t=>now-t<1800);crouchPressTimes.push(now);if(crouchPressTimes.length>=3){stamina=Math.max(0,stamina-42);fatigueUntil=now+2600;crouchLocked=true;crouchPressTimes=[];feed("ПЕРСОНАЖ УСТАЛ — ПЕРЕДЫШКА");}}if(e.code==="Escape"&&active){e.preventDefault();if(!$ ("shopOverlay").classList.contains("hidden")){toggleShop(false);return}settingsOpen?closeSettings():openSettings();return}if(e.code==="AltLeft"&&active){e.preventDefault();if(document.pointerLockElement===renderer.domElement)document.exitPointerLock?.();return}if(settingsOpen)return;keys[e.code]=true;if(["Digit1","Digit2","Digit3","Digit4","KeyR","ControlLeft","ControlRight","Space"].includes(e.code))e.preventDefault();if(e.code==="Digit1")switchWeapon("pistol");if(e.code==="Digit2")switchWeapon("rifle");if(e.code==="Digit3")switchWeapon("shotgun");if(e.code==="Digit4")switchWeapon("awp");if(e.code==="KeyB")toggleShop();if(e.code==="KeyR")reload()});document.addEventListener("keyup",e=>keys[e.code]=false);
document.addEventListener("mousedown",e=>{if(e.button===0){fireHeld=true;shoot()}if(e.button===2&&currentWeapon==="awp")setScope(true);});
document.addEventListener("mouseup",e=>{if(e.button===0)fireHeld=false;if(e.button===2)setScope(false);});
document.addEventListener("contextmenu",e=>e.preventDefault());
function blocked(x,z){if(x < -22.35 || x > 22.35 || z < -22.35 || z > 22.35)return true;return obstacles.some(o=>Math.abs(x-o.x)<o.sx/2+.48&&Math.abs(z-o.z)<o.sz/2+.48)}
const clock=new THREE.Clock();function animate(){requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.05);
 if(active){if(fireHeld&&currentWeapon&&currentWeapon!=="shotgun"&&currentWeapon!=="pistol")shoot();let f=(keys.KeyW?1:0)-(keys.KeyS?1:0),s=(keys.KeyD?1:0)-(keys.KeyA?1:0),len=Math.hypot(f,s)||1;f/=len;s/=len;
  const wantsCrouch=Boolean(keys.ControlLeft||keys.ControlRight);const now=performance.now();crouchLocked=now<fatigueUntil||stamina<=0;if(wantsCrouch&&!crouchLocked){stamina=Math.max(0,stamina-dt*18);if(stamina<=0){fatigueUntil=now+1800;crouchLocked=true;feed("ВЫНОСЛИВОСТЬ ИСЧЕРПАНА");}}else if(!wantsCrouch){stamina=Math.min(100,stamina+dt*24)}
  const crouched=wantsCrouch&&!crouchLocked;const grounded=jumpY<=0.001&&jumpVelocity<=0;if(keys.Space&&grounded&&!crouched)jumpVelocity=7.1;const bhopActive=keys.Space&&!crouched;const speed=(crouched?3.15:(bhopActive?7.5:6.7))*dt;const dx=(-Math.sin(me.yaw)*f+Math.cos(me.yaw)*s)*speed,dz=(-Math.cos(me.yaw)*f-Math.sin(me.yaw)*s)*speed;if(!blocked(me.x+dx,me.z))me.x+=dx;if(!blocked(me.x,me.z+dz))me.z+=dz;
  const moving=Math.abs(f)+Math.abs(s)>.1;if(moving)walkPhase+=dt*(crouched?7:11);if(jumpY>0||jumpVelocity>0){jumpVelocity-=19.5*dt;jumpY=Math.max(0,jumpY+jumpVelocity*dt);if(jumpY===0)jumpVelocity=0;}const targetHeight=crouched?1.02:1.65;cameraHeight+=(targetHeight-cameraHeight)*Math.min(1,dt*12);camera.position.set(me.x,cameraHeight+jumpY+(moving?Math.sin(walkPhase*2)*(crouched?.012:.025):0),me.z);camera.rotation.order="YXZ";camera.rotation.y=me.yaw;camera.rotation.x=me.pitch;gunGroup.position.z=-.66;gunGroup.position.y=(crouched?-.46:-.35)-jumpY*.035+(moving?Math.abs(Math.sin(walkPhase))*(crouched?.006:.012):0);
  const staminaFill=$("staminaFill");staminaFill.style.width=stamina+"%";staminaFill.classList.toggle("exhausted",stamina<25);$("staminaHud").classList.toggle("crouching",crouched);
  if(performance.now()-lastMove>50){send({type:"move",x:me.x,z:me.z,rot:me.yaw});lastMove=performance.now()}}
 for(let i=effects.length-1;i>=0;i--){const e=effects[i];e.life-=dt;e.obj.material.opacity=Math.max(0,e.life/e.max);if(e.life<=0){scene.remove(e.obj);e.obj.geometry.dispose();e.obj.material.dispose();effects.splice(i,1)}}
 for(const r of remote.values()){const moving=Math.abs(r.data.x-r.mesh.position.x)+Math.abs(r.data.z-r.mesh.position.z)>.02;for(let i=0;i<r.mesh.userData.limbs.length;i++){const limb=r.mesh.userData.limbs[i];limb.rotation.x=moving?Math.sin(performance.now()*.012+i*Math.PI)*.45:0}}
 renderer.render(scene,camera)}
buildMap("urban");currentWeapon=null;buildGun();updateWeaponHud();updateScopeHud();animate();addEventListener("resize",()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,2))});
