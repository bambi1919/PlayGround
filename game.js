import * as THREE from 'three';

const $ = s => document.querySelector(s);
const canvas = $('#scene');
const tracks = [
  {name:'Redrock Run',type:'CANYON / FAST',shape:[[0,0],[24,-7],[39,-27],[31,-52],[12,-64],[-15,-61],[-33,-45],[-38,-23],[-25,-5]],seed:2,color:0xc7803c,accent:'#e5a056',trees:38,bankGain:5.8},
  {name:'Pine Hollow',type:'FOREST / FLOW',shape:[[0,0],[19,-5],[35,-20],[32,-38],[16,-49],[-3,-48],[-17,-36],[-34,-31],[-38,-15],[-22,-4]],seed:7,color:0xb88651,accent:'#b5ca77',trees:90,bankGain:3.2},
  {name:'Quarry 9',type:'QUARRY / TECH',shape:[[0,0],[15,-4],[23,-16],[17,-27],[30,-37],[20,-51],[-2,-55],[-18,-46],[-30,-50],[-38,-34],[-28,-22],[-34,-9],[-18,-1]],seed:11,color:0xb9824b,accent:'#d4b085',trees:19,bankGain:9.2},
  {name:'Dustbowl',type:'BADLANDS / WIDE',shape:[[0,0],[32,-2],[48,-18],[43,-40],[26,-57],[1,-62],[-22,-57],[-43,-44],[-48,-23],[-35,-6],[-15,1]],seed:15,color:0xc68a50,accent:'#edca85',trees:12,bankGain:1.8}
];
let scene,camera,renderer,clock,trackGroup,worldGroup,kart,curve,trackLength,trackData=[],currentTrack=0;
let mode='menu',paused=false,speed=0,distance=0,lateral=0,steerVel=0,raceElapsed=0,lap=0,wear=0,soundOn=true,audioCtx=null,lastToast=0;
const keys={};
const MAT=(color,roughness=.85)=>new THREE.MeshStandardMaterial({color,roughness});
const matDirt=new THREE.MeshStandardMaterial({color:0xffffff,roughness:1,vertexColors:true});
const matWear=new THREE.MeshStandardMaterial({color:0xffffff,roughness:1,vertexColors:true});
const wheelMeshes=[];

function init(){
  scene=new THREE.Scene();scene.background=new THREE.Color(0xa6ad9a);scene.fog=new THREE.FogExp2(0x9ca58f,.0033);
  camera=new THREE.PerspectiveCamera(54,innerWidth/innerHeight,.1,600);
  try {
    renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false});
  } catch (error) {
    const loading=$('#loading');
    loading.innerHTML='<span class="loader-mark">D</span><span>WEBGL IS REQUIRED TO RACE</span>'; 
    loading.classList.remove('done');
    return;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.8));renderer.setSize(innerWidth,innerHeight);renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.02;
  const hemi=new THREE.HemisphereLight(0xdfe7c9,0x514b35,1.15);scene.add(hemi);
  const sun=new THREE.DirectionalLight(0xffe6bd,2.1);sun.position.set(-45,75,28);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.left=-100;sun.shadow.camera.right=100;sun.shadow.camera.top=100;sun.shadow.camera.bottom=-100;sun.shadow.bias=-.0002;scene.add(sun);
  const fill=new THREE.DirectionalLight(0xd5e0dc,.38);fill.position.set(45,28,-50);scene.add(fill);
  clock=new THREE.Clock();buildWorld();makeKart();buildTrack(0);setupUI();onResize();animate();
  setTimeout(()=>{$('#loading').classList.add('done')},350);
}
function buildWorld(){
  worldGroup=new THREE.Group();scene.add(worldGroup);
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(500,500),MAT(0x7d8669));ground.rotation.x=-Math.PI/2;ground.position.y=-1.05;ground.receiveShadow=true;worldGroup.add(ground);
  // Distant layered ridges anchor each venue in a broad, open landscape.
  const ridgeMat=[MAT(0x6a765f),MAT(0x7a8065),MAT(0x899078)];
  for(let ring=0;ring<3;ring++){
    const group=new THREE.Group();worldGroup.add(group);const radius=92+ring*21;
    for(let i=0;i<42;i++){
      const a=i/42*Math.PI*2;const h=10+Math.sin(i*2.7+ring)*5+Math.cos(i*.83)*3;
      const geo=new THREE.ConeGeometry(8+Math.random()*6,h,5);const m=new THREE.Mesh(geo,ridgeMat[ring]);m.position.set(Math.sin(a)*radius,h/2-1,Math.cos(a)*radius);m.rotation.y=a*.3;m.receiveShadow=true;group.add(m);
    }
  }
  const sky=new THREE.Mesh(new THREE.SphereGeometry(350,20,14),new THREE.MeshBasicMaterial({color:0xa7b29b,side:THREE.BackSide}));scene.add(sky);
}
function makeKart(){
  kart=new THREE.Group();const chassis=new THREE.Group();kart.add(chassis);kart.userData.chassis=chassis;scene.add(kart);
  const frame=MAT(0x202923),rubber=MAT(0x151715),rim=MAT(0xa5a99b,.58),black=MAT(0x101311),seatmat=MAT(0x242b24),red=MAT(0xd4ed65,.45),metal=MAT(0xc3c8b7,.42);
  const box=(w,h,d,material,x,y,z,bevel=0)=>{const g=bevel?new THREE.BoxGeometry(w,h,d):new THREE.BoxGeometry(w,h,d);const o=new THREE.Mesh(g,material);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;chassis.add(o);return o};
  // Axles, low tubular frame, nose and side pods.
  box(1.05,.14,2.15,frame,0,.32,0);box(.78,.28,.66,red,0,.53,-.67);box(.69,.21,.56,frame,0,.46,.54);
  box(.24,.24,.9,red,-.61,.39,0);box(.24,.24,.9,red,.61,.39,0);
  const seat=new THREE.Mesh(new THREE.CylinderGeometry(.28,.34,.72,12),seatmat);seat.position.set(0,.71,.46);seat.rotation.x=-.13;seat.scale.set(1,.8,1);seat.castShadow=true;chassis.add(seat);
  const seatBack=new THREE.Mesh(new THREE.BoxGeometry(.52,.56,.14),seatmat);seatBack.position.set(0,.88,.72);seatBack.rotation.x=-.14;seatBack.castShadow=true;chassis.add(seatBack);
  // Visible driver helmet and shoulders.
  const torso=new THREE.Mesh(new THREE.CapsuleGeometry(.22,.38,4,8),MAT(0x33413a));torso.position.set(0,1.12,.28);torso.rotation.x=-.18;torso.castShadow=true;chassis.add(torso);
  const helmet=new THREE.Mesh(new THREE.SphereGeometry(.22,16,12),MAT(0xe4e4cc,.45));helmet.position.set(0,1.51,.1);helmet.scale.set(1,.98,1.05);helmet.castShadow=true;chassis.add(helmet);
  const visor=new THREE.Mesh(new THREE.BoxGeometry(.32,.08,.08),MAT(0x233d43,.25));visor.position.set(0,1.52,-.065);chassis.add(visor);
  const wheelGeo=new THREE.CylinderGeometry(.31,.31,.2,18);wheelGeo.rotateZ(Math.PI/2);
  for(const [x,z] of [[-.78,-.68],[.78,-.68],[-.78,.7],[.78,.7]]){
    const wg=new THREE.Group();wg.position.set(x,.31,z);chassis.add(wg);
    const w=new THREE.Mesh(wheelGeo,rubber);w.castShadow=true;wg.add(w);
    const hub=new THREE.Mesh(new THREE.CylinderGeometry(.115,.115,.208,12),rim);hub.rotation.z=Math.PI/2;wg.add(hub);
    for(let k=0;k<8;k++){const spoke=new THREE.Mesh(new THREE.BoxGeometry(.025,.16,.025),metal);spoke.position.y=Math.cos(k*Math.PI/4)*.08;spoke.position.z=Math.sin(k*Math.PI/4)*.08;wg.add(spoke)}
    wheelMeshes.push({group:wg,wheel:w,front:z<0});
  }
  // Steering hoop, front bumper and exhaust.
  const bumper=new THREE.Mesh(new THREE.TorusGeometry(.58,.065,8,18,Math.PI),metal);bumper.rotation.z=Math.PI;bumper.position.set(0,.34,-1.13);bumper.scale.set(1,.54,1);chassis.add(bumper);
  const steering=new THREE.Mesh(new THREE.TorusGeometry(.21,.028,7,18),MAT(0x171b18));steering.position.set(0,1.13,-.08);steering.rotation.x=.8;chassis.add(steering);
  const pipe=new THREE.Mesh(new THREE.CylinderGeometry(.075,.075,.4,10),metal);pipe.rotation.x=Math.PI/2;pipe.position.set(.35,.55,.88);chassis.add(pipe);
  // Number plate and race number.
  box(.42,.28,.045,MAT(0x172017),0,.76,-1.01);
  const plate=new THREE.Mesh(new THREE.BoxGeometry(.05,.01,.005),MAT(0xd6f36b));plate.position.set(0,.76,-1.035);chassis.add(plate);
  kart.scale.setScalar(1.06);
}
function makeCurve(track){
  const pts=track.shape.map(([x,z],i)=>new THREE.Vector3(x,Math.sin(i*.7+track.seed)*.45,z));
  return new THREE.CatmullRomCurve3(pts,true,'catmullrom',.42);
}
function buildTrack(index){
  if(trackGroup){scene.remove(trackGroup);disposeGroup(trackGroup)}
  trackGroup=new THREE.Group();scene.add(trackGroup);currentTrack=index;const tr=tracks[index];curve=makeCurve(tr);trackLength=curve.getLength();const count=560,width=8.5;trackData=[];
  const centers=[],sides=[],bankSlopes=[];const sampleStep=1/count,segmentLength=trackLength/count;
  for(let i=0;i<=count;i++){const t=i/count,p=curve.getPointAt(t),tan=curve.getTangentAt(t).normalize();p.y=0.12+Math.sin(t*Math.PI*8+tr.seed)*.36+Math.sin(t*Math.PI*2)*.34;const side=new THREE.Vector3(-tan.z,0,tan.x).normalize();const before=curve.getTangentAt((t-sampleStep+1)%1).normalize(),after=curve.getTangentAt((t+sampleStep)%1).normalize();const signedCurvature=(before.z*after.x-before.x*after.z)/(2*segmentLength);const bankSlope=THREE.MathUtils.clamp(signedCurvature*tr.bankGain,-.42,.42);centers.push(p);sides.push(side);bankSlopes.push(bankSlope);trackData.push({wear:0,mark:0});}
  // Broad groomed dirt lane, subtly crowned and shaded into realistic road shoulders.
  const pos=[],colors=[],indices=[];const across=12;
  for(let i=0;i<=count;i++)for(let j=0;j<=across;j++){
    const q=j/across*2-1,p=centers[i].clone().addScaledVector(sides[i],q*width);const crown=(1-Math.abs(q))*.16;p.y+=bankSlopes[i]*q*width+crown;pos.push(p.x,p.y,p.z);
    const edge=Math.abs(q);const c=new THREE.Color().setHSL(.085+Math.sin(i*.19+tr.seed)*.008,.48, .27-edge*.055+Math.sin(i*.71+j*2.4)*.01);colors.push(c.r,c.g,c.b);
    if(i<count&&j<across){const a=i*(across+1)+j,b=a+across+1;indices.push(a,a+1,b,b,a+1,b+1)}
  }
  const roadGeo=new THREE.BufferGeometry();roadGeo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));roadGeo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));roadGeo.setIndex(indices);roadGeo.computeVertexNormals();const road=new THREE.Mesh(roadGeo,matDirt);road.receiveShadow=true;road.castShadow=false;trackGroup.add(road);
  // Narrow, dark wheel-path ribbons start as faint grooves and deepen with repeated laps.
  const markPos=[],markColors=[],markIndices=[];
  for(let i=0;i<=count;i++)for(let path=0;path<2;path++)for(let edge=0;edge<2;edge++){
    const x=(path===0?-.92:.92)+(edge===0?-.12:.12);const p=centers[i].clone().addScaledVector(sides[i],x);p.y+=bankSlopes[i]*x+.29;markPos.push(p.x,p.y,p.z);
    const c=new THREE.Color(0x594331);const visibility=.003;markColors.push(c.r*visibility,c.g*visibility,c.b*visibility);
  }
  const rows=4;
  for(let i=0;i<count;i++)for(let p=0;p<2;p++){const base=i*rows+p*2;markIndices.push(base,base+1,base+rows,base+1,base+rows+1,base+rows)}
  const markGeo=new THREE.BufferGeometry();markGeo.setAttribute('position',new THREE.Float32BufferAttribute(markPos,3));markGeo.setAttribute('color',new THREE.Float32BufferAttribute(markColors,3));markGeo.setIndex(markIndices);markGeo.computeVertexNormals();const marks=new THREE.Mesh(markGeo,matWear);marks.userData.colorAttribute=markGeo.attributes.color;trackGroup.add(marks);trackGroup.userData.marks=marks;trackGroup.userData.centers=centers;trackGroup.userData.sides=sides;trackGroup.userData.bankSlopes=bankSlopes;trackGroup.userData.count=count;
  // Shoulder strips and clean white/ochre edge lines.
  for(const sideSign of [-1,1]){
    addRibbon(centers,sides,sideSign*(width+1.15),sideSign*(width+2.6),.05, MAT(0x635b43));
    addRibbon(centers,sides,sideSign*(width+.08),sideSign*(width+.22),.08, MAT(0xd8caa0));
  }
  // Distant fence, tire markers, straw bales and course flags.
  const wood=MAT(0x544e3a),rope=MAT(0xa49a70),bale=MAT(0xb59054),tire=MAT(0x272b27);
  for(let i=0;i<count;i+=7){if(i%3===0)continue;const p=centers[i],s=sides[i];for(const sign of [-1,1]){
    const offset=width+3.1;if(i%28===0){const post=new THREE.Mesh(new THREE.CylinderGeometry(.09,.12,1.15,7),wood);post.position.copy(p).addScaledVector(s,sign*offset);post.position.y=.48;post.castShadow=true;trackGroup.add(post);const ropeMesh=new THREE.Mesh(new THREE.CylinderGeometry(.025,.025,3.1,5),rope);ropeMesh.rotation.z=Math.PI/2;ropeMesh.position.copy(post.position).add(new THREE.Vector3(0,.18,0));ropeMesh.rotation.set(Math.PI/2,0,Math.atan2(s.x,s.z));trackGroup.add(ropeMesh);}
    if(i%21===0){const baleMesh=new THREE.Mesh(new THREE.BoxGeometry(.9,.55,.72),bale);baleMesh.position.copy(p).addScaledVector(s,sign*(width+1.25));baleMesh.position.y=.31;baleMesh.rotation.y=Math.atan2(s.x,s.z);baleMesh.castShadow=true;trackGroup.add(baleMesh)}
    if(i%49===0){const stack=new THREE.Mesh(new THREE.TorusGeometry(.38,.12,7,12),tire);stack.position.copy(p).addScaledVector(s,sign*(width+1.5));stack.position.y=.43;stack.castShadow=true;trackGroup.add(stack)}
  }}
  // Start gantry and check pattern at the start / finish.
  const start=centers[0],side=sides[0],tangent=curve.getTangentAt(0);const yaw=Math.atan2(-tangent.x,-tangent.z);
  const gantry=new THREE.Group();gantry.position.copy(start).addScaledVector(tangent,28);gantry.position.y=4.2;gantry.rotation.y=yaw;const gm=MAT(0x252c25);
  for(const x of [-10.2,10.2]){const post=new THREE.Mesh(new THREE.BoxGeometry(.22,4.2,.22),gm);post.position.set(x,-2,0);post.castShadow=true;gantry.add(post)}
  const beam=new THREE.Mesh(new THREE.BoxGeometry(20.5,.3,.34),gm);beam.position.y=0;gantry.add(beam);
  const sign=new THREE.Mesh(new THREE.BoxGeometry(4.5,.9,.42),MAT(0x1d2820));sign.position.set(0,-.8,0);gantry.add(sign);
  for(let x=-1.8;x<=1.8;x+=.6)for(let y=-1.05;y<-.53;y+=.26){const cube=new THREE.Mesh(new THREE.BoxGeometry(.29,.25,.04),MAT((Math.round((x+1.8)/.6)+Math.round((y+1.05)/.26))%2===0?0xe5e2ce:0x263027));cube.position.set(x,y,-.23);gantry.add(cube)}trackGroup.add(gantry);
  // Trees and brush on the infield and outer hills.
  const rng=mulberry32(tr.seed);const treeMat=MAT(index===1?0x344c39:0x42513b),trunkMat=MAT(0x554937),bushMat=MAT(0x65714a);
  for(let i=0;i<tr.trees;i++){
    const t=rng(),k=Math.floor(t*count),sign=rng()<.5?-1:1,dist=width+7+rng()*30,p=centers[k],s=sides[k];const x=p.x+s.x*sign*dist,z=p.z+s.z*sign*dist;const scale=.7+rng()*1.5;
    if(index===1||rng()>.25){const h=(index===1?5.2:3.8)*scale;const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.17*scale,.28*scale,h*.43,7),trunkMat);trunk.position.set(x,h*.22-.3,z);trunk.castShadow=true;trackGroup.add(trunk);for(let tier=0;tier<3;tier++){const cone=new THREE.Mesh(new THREE.ConeGeometry((index===1?2.1:2.5)*scale,h*.37,7),treeMat);cone.position.set(x,h*(.42+tier*.22)-.3,z);cone.castShadow=true;trackGroup.add(cone)}}else{const b=new THREE.Mesh(new THREE.DodecahedronGeometry(1.2*scale,0),bushMat);b.position.set(x,.25,z);b.scale.set(1,.55,1);trackGroup.add(b)}
  }
  // Infield scrub / rock scatter for scale and texture.
  for(let i=0;i<110;i++){const k=Math.floor(rng()*count),p=centers[k],s=sides[k],sg=rng()<.5?-1:1,dist=3+rng()*25;const rock=new THREE.Mesh(new THREE.DodecahedronGeometry(.15+rng()*.42,0),MAT([0x777565,0x6b6c58,0x9a8b6a][i%3]));rock.position.set(p.x+s.x*sg*dist,-.2+rng()*.08,p.z+s.z*sg*dist);rock.scale.set(1,.55,.8);rock.rotation.set(rng(),rng(),rng());rock.castShadow=true;trackGroup.add(rock)}
  // Decorative color wash so each track has a distinct sunset tint.
  scene.fog.color.setHex(index===1?0x99a790:index===2?0xa9a291:index===3?0xb5a584:0xa6ad9a);
  const sun=scene.children.find(o=>o.isDirectionalLight);if(sun)sun.color.set(index===1?0xffefd7:0xffe6bd);
  distance=0;lap=0;lateral=0;steerVel=0;speed=0;wear=0;raceElapsed=0;updateWearUI();updateKart(0,true);
}
function addRibbon(centers,sides,a,b,y,material){const verts=[],idx=[];for(let i=0;i<centers.length;i++){for(const d of [a,b]){const p=centers[i].clone().addScaledVector(sides[i],d);p.y=y;verts.push(p.x,p.y,p.z)}if(i<centers.length-1){const n=i*2;idx.push(n,n+1,n+2,n+1,n+3,n+2)}}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));g.setIndex(idx);g.computeVertexNormals();const mesh=new THREE.Mesh(g,material);mesh.receiveShadow=true;trackGroup.add(mesh)}
function disposeGroup(group){group.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material&&Array.isArray(o.material))o.material.forEach(m=>m.dispose());else if(o.material&&o.material!==matDirt&&o.material!==matWear)o.material.dispose()})}
function mulberry32(a){return function(){let t=a+=0x6D2B79F5;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}}
function setupUI(){
  $('#trackPicker').innerHTML=tracks.map((t,i)=>`<button class="track-option ${i===0?'active':''}" data-track="${i}"><span class="track-num">0${i+1} / CIRCUIT</span><span class="track-name">${t.name}</span><span class="track-type">${t.type}</span></button>`).join('');
  $('#trackPicker').addEventListener('click',e=>{const b=e.target.closest('[data-track]');if(!b)return;document.querySelectorAll('.track-option').forEach(x=>x.classList.toggle('active',x===b));buildTrack(+b.dataset.track);});
  $('#startButton').onclick=startRace;$('#pauseButton').onclick=togglePause;$('#resumeButton').onclick=togglePause;$('#restartButton').onclick=()=>{buildTrack(currentTrack);startRace()};$('#menuButton').onclick=showMenu;$('#againButton').onclick=()=>{buildTrack(currentTrack);startRace()};$('#finishMenuButton').onclick=showMenu;
  $('#soundToggle').onclick=()=>{soundOn=!soundOn;$('#soundToggle').classList.toggle('muted',!soundOn);$('.sound-label').textContent=soundOn?'SOUND ON':'SOUND OFF';if(soundOn)startAudio()};
  window.addEventListener('keydown',e=>{keys[e.code]=true;if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventDefault();if(e.code==='Escape'&&mode==='race')togglePause()});window.addEventListener('keyup',e=>keys[e.code]=false);
  document.querySelectorAll('.mobile-controls button').forEach(b=>{const c=b.dataset.control;b.addEventListener('pointerdown',e=>{e.preventDefault();keys['mobile_'+c]=true;b.setPointerCapture(e.pointerId)});['pointerup','pointercancel','lostpointercapture'].forEach(ev=>b.addEventListener(ev,()=>keys['mobile_'+c]=false))});
  window.addEventListener('resize',onResize);
}
function startRace(){mode='race';paused=false;$('#welcomeScreen').classList.add('hidden');$('#pauseScreen').classList.add('hidden');$('#finishScreen').classList.add('hidden');$('#raceHud').classList.remove('hidden');$('#raceControls').classList.remove('hidden');$('#mobileControls').classList.remove('hidden');$('#trackToast').classList.remove('hidden');setTimeout(()=>$('#trackToast').classList.add('hidden'),2400);startAudio();}
function showMenu(){mode='menu';paused=false;$('#welcomeScreen').classList.remove('hidden');$('#raceHud').classList.add('hidden');$('#pauseScreen').classList.add('hidden');$('#finishScreen').classList.add('hidden');$('#raceControls').classList.add('hidden');$('#mobileControls').classList.add('hidden');$('#trackToast').classList.add('hidden');}
function togglePause(){if(mode!=='race')return;paused=!paused;$('#pauseScreen').classList.toggle('hidden',!paused);$('#raceControls').classList.toggle('hidden',paused);$('#mobileControls').classList.toggle('hidden',paused);}
function onResize(){if(!renderer)return;camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);}
function nearestIndex(t){return Math.floor(((t%1+1)%1)*trackGroup.userData.count)}
function updateKart(dt,instant=false){
  const t=((distance/trackLength)%1+1)%1;const point=curve.getPointAt(t),tangent=curve.getTangentAt(t).normalize(),side=new THREE.Vector3(-tangent.z,0,tangent.x).normalize();
  const p=point.clone().addScaledVector(side,lateral);const grade=Math.sin(t*Math.PI*8+tracks[currentTrack].seed)*.36+Math.sin(t*Math.PI*2)*.34;
  const index=nearestIndex(t),bankSlope=trackGroup.userData.bankSlopes[index]||0,bankAngle=Math.atan(bankSlope);
  p.y=.12+grade+bankSlope*lateral+.18;
  const baseYaw=Math.atan2(-tangent.x,-tangent.z);
  kart.rotation.y=baseYaw+steerVel*.13;
  kart.rotation.z=instant?bankAngle:THREE.MathUtils.damp(kart.rotation.z,bankAngle-steerVel*.03,4,dt);
  kart.rotation.x=instant?0:THREE.MathUtils.damp(kart.rotation.x,Math.sin(distance/trackLength*Math.PI*16+tracks[currentTrack].seed)*.022,3,dt);
  if(kart.userData.chassis)kart.userData.chassis.rotation.z=instant?0:THREE.MathUtils.damp(kart.userData.chassis.rotation.z,-steerVel*.025,3,dt);
  for(const item of wheelMeshes){if(item.front)item.group.rotation.y=steerVel*.035;if(!instant)item.wheel.rotation.x-=speed*dt*1.7;}
  const behind=new THREE.Vector3(0,5.1,10.8).applyAxisAngle(new THREE.Vector3(0,1,0),baseYaw);const target=p.clone().add(behind);target.y+=.7;
  if(instant){camera.position.copy(target);camera.lookAt(p.x,p.y+1.1,p.z)}else{camera.position.lerp(target,1-Math.exp(-dt*3.4));const look=p.clone().addScaledVector(tangent,4);look.y+=1;camera.lookAt(look)}
}
function updateWear(dt){
  const n=trackGroup.userData.count,index=nearestIndex(distance/trackLength),attr=trackGroup.userData.marks.userData.colorAttribute;const colors=attr.array;let active=0;
  for(let j=-5;j<=5;j++){const k=(index+j+n)%n;const segment=trackData[k];const along=Math.abs(j);const driveFactor=Math.max(0,1-along/5);const laneOffset=Math.abs(lateral-(lateral>0?.92:-.92));const laneFactor=THREE.MathUtils.clamp(1-laneOffset/2.5,0,1);segment.wear=Math.min(1,segment.wear+dt*(.24+speed/38)*driveFactor*laneFactor);segment.mark=Math.max(segment.mark,segment.wear);}
  for(let i=0;i<n;i++){const a=trackData[i].wear;active+=a;const bright=.003+a*.12;for(let row=0;row<4;row++){const ix=(i*4+row)*3;colors[ix]=.32*bright;colors[ix+1]=.22*bright;colors[ix+2]=.12*bright}}
  attr.needsUpdate=true;wear=Math.round(active/n*100);updateWearUI();
}
function updateWearUI(){if($('#wearValue')){$('#wearValue').textContent=`${wear}%`;$('#wearFill').style.width=`${Math.min(100,wear*2.7)}%`}}
function formatTime(s){const m=Math.floor(s/60),sec=Math.floor(s%60),cs=Math.floor((s%1)*100);return`${String(m).padStart(2,'0')}:${String(sec).padStart(2,'0')}.${String(cs).padStart(2,'0')}`}
function updateHUD(){const l=Math.min(3,Math.floor(distance/trackLength));$('#lapCurrent').textContent=String(Math.min(3,l+1)).padStart(2,'0');$('#raceTime').textContent=formatTime(raceElapsed);$('#speed').textContent=String(Math.round(speed*3.6)).padStart(3,'0');$('#raceProgress').style.width=`${Math.min(100,distance/(trackLength*3)*100)}%`;if(lap!==l){lap=l;if(l>0&&l<3)showToast(`LAP ${l+1} — KEEP IT CLEAN`)}if(distance>=trackLength*3)finishRace()}
function showToast(msg){$('#toastText').textContent=msg;$('#trackToast').classList.remove('hidden');lastToast=2.3}
function finishRace(){mode='finish';$('#raceHud').classList.add('hidden');$('#raceControls').classList.add('hidden');$('#mobileControls').classList.add('hidden');$('#trackToast').classList.add('hidden');$('#finalTime').textContent=formatTime(raceElapsed);$('#finalWear').textContent=`${wear}%`;$('#finishScreen').classList.remove('hidden');speed=0;}
function startAudio(){if(!soundOn)return;try{audioCtx ||= new (window.AudioContext||window.webkitAudioContext)();if(audioCtx.state==='suspended')audioCtx.resume()}catch{}}
function engineSound(){if(!audioCtx||!soundOn||mode!=='race')return;const now=audioCtx.currentTime;if(!engineSound.osc){engineSound.osc=audioCtx.createOscillator();engineSound.gain=audioCtx.createGain();engineSound.filter=audioCtx.createBiquadFilter();engineSound.filter.type='lowpass';engineSound.filter.frequency.value=230;engineSound.osc.type='sawtooth';engineSound.osc.connect(engineSound.filter);engineSound.filter.connect(engineSound.gain);engineSound.gain.connect(audioCtx.destination);engineSound.osc.start();engineSound.gain.gain.value=0}engineSound.osc.frequency.setTargetAtTime(47+speed*3.8,now,.08);engineSound.gain.gain.setTargetAtTime(paused?.0001:.018+speed*.0008,now,.1)}
function animate(){requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.045);if(mode==='race'&&!paused){const gas=keys.KeyW||keys.ArrowUp||keys.mobile_gas,brake=keys.KeyS||keys.ArrowDown||keys.mobile_brake,left=keys.KeyA||keys.ArrowLeft||keys.mobile_left,right=keys.KeyD||keys.ArrowRight||keys.mobile_right,hand=keys.Space;
    const off= Math.abs(lateral)>6.6;const accel=gas?15:0;const braking=brake?29:0;speed+=accel*dt;speed-=braking*dt;speed-= (1.55+(off?speed*.28:0)+(hand?speed*.82:0))*dt;speed=THREE.MathUtils.clamp(speed,-3,29);
    const steer=(right?1:0)-(left?1:0);steerVel=THREE.MathUtils.damp(steerVel,steer*(.53+Math.min(speed/18,.48)),hand?2.8:4.2,dt);lateral+=steerVel*(.46+Math.max(speed,0)*.17)*dt*(hand?2.45:1);
    lateral*=Math.max(0,1-dt*(Math.abs(steer)<.01?.19:.035));if(Math.abs(lateral)>9.7){lateral=Math.sign(lateral)*9.7;speed*=.94}
    const driftFactor=1+Math.min(Math.abs(steerVel)*.04,.07);distance+=Math.max(-2,speed)*dt*driftFactor;if(distance<0)distance=0;raceElapsed+=dt;updateWear(dt);updateHUD();
    if(lastToast>0){lastToast-=dt;if(lastToast<=0)$('#trackToast').classList.add('hidden')}
  }else if(mode==='menu'){speed=0}
  updateKart(dt);engineSound();renderer.render(scene,camera)}
init();
