import * as THREE from 'three';
import {Locomotion} from './locomotion.js';
import {XRManager} from './xr-manager.js';
import {DesktopHands} from './desktop-hands.js';
const $=id=>document.getElementById(id);
const sceneContainer=$('scene-container'), video=$('webcam'), canvas=$('hand-canvas');
const scene=new THREE.Scene();scene.background=new THREE.Color(0x121c2d);scene.fog=new THREE.Fog(0x121c2d,18,50);
const camera=new THREE.PerspectiveCamera(65,1,0.01,100);camera.position.set(0,1.6,5.2);
const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));renderer.setSize(sceneContainer.clientWidth,sceneContainer.clientHeight);renderer.xr.enabled=false;renderer.outputColorSpace=THREE.SRGBColorSpace;sceneContainer.appendChild(renderer.domElement);
scene.add(new THREE.HemisphereLight(0xcbdcff,0x4d5260,2));const light=new THREE.DirectionalLight(0xffffff,2);light.position.set(-4,8,5);scene.add(light);
const model=new THREE.Group();scene.add(model);
// Demonstration architectural model: compact footprint, walls with door gaps, colored test blocks.
const floor=new THREE.Mesh(new THREE.PlaneGeometry(12,10),new THREE.MeshStandardMaterial({color:0x8995a5,roughness:.85}));floor.rotation.x=-Math.PI/2;floor.position.y=0;model.add(floor);
const grid=new THREE.GridHelper(12,60,0x52647c,0x36465b);grid.position.y=.012;model.add(grid);
const wallMat=new THREE.MeshStandardMaterial({color:0xe2e8f0,roughness:.8}),accentMat=new THREE.MeshStandardMaterial({color:0x76c8b3,roughness:.6}),doorMat=new THREE.MeshStandardMaterial({color:0x8a6345});
function wall(x,z,w,h,d){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),wallMat);m.position.set(x,h/2,z);model.add(m);}
// Perimeter walls, with intentional openings for doorways
wall(0,-5,12,2.2,.18);wall(-6,0,.18,2.2,10);wall(6,0,.18,2.2,10);wall(-2.4,5,7.2,2.2,.18);wall(4.2,5,3.6,2.2,.18);
wall(-1.5,0,.18,2.2,5.6);wall(2.4,-1.2,.18,2.2,4.8);wall(0,2.2,4.8,2.2,.18);
function box(x,y,z,w,h,d,color){const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshStandardMaterial({color,roughness:.65}));mesh.position.set(x,y+h/2,z);model.add(mesh);return mesh;}
// Door panels and openings as a visual cue; doorway gaps are left in walls.
box(-4.2,0,-4.89,.85,1.9,.06,0x947455);box(0,0,4.89,.9,1.9,.06,0x947455);box(-1.2,0,2.15,.9,1.9,.06,0x947455);
box(-4.5,0,-1.5,.8,.6,.8,0x87b8a8);box(-3.5,0,-1.5,.8,1.1,.8,0x8b9dbd);box(4,0,0,1,1.4,1,0xc9a47d);box(4,0,2,1,.5,1,0xd6b58b);box(0,0,-3,1,1.7,1,0xb1c1d6);box(1.4,0,-3,.8,.8,.8,0x91ad9f);
// Reference height poles and directional markers
for(let i=0;i<3;i++){const pole=new THREE.Mesh(new THREE.CylinderGeometry(.025,.025,1.7,8),accentMat);pole.position.set(-5+i*1.1,.85,3.8);model.add(pole);}
const arrow=new THREE.ArrowHelper(new THREE.Vector3(0,0,-1),new THREE.Vector3(0,.35,0),1.2,0x4dd6b2,.25,.15);model.add(arrow);
const scaleLabel=box(0,0,0,.08,1.7,.08,0xf3d28a);scaleLabel.position.x=5.4;scaleLabel.position.z=3.8;
const locomotion=new Locomotion(camera,model,{speed:.7,turnSpeed:1.1});
let activeGesture=null, desktopHands=null, xrManager=null, xrActive=false,lastTime=performance.now(),fpsFrames=0,fpsTime=0,fpsValue=0;
const xrBadge=document.createElement('div');xrBadge.className='xr-indicator';xrBadge.textContent='Desktop preview';sceneContainer.appendChild(xrBadge);
function updateUI(data){activeGesture=data?.gesture||null;locomotion.setGesture(activeGesture);$('tracking-state').textContent=data?.tracking?'Tracking':'Not tracking';$('active-hand').textContent=data?.hand||'—';$('gesture').textContent=activeGesture||'None';$('status').textContent=data?.tracking?(activeGesture?`Gesture: ${activeGesture}`:'Hand detected · no pinch'):'Desktop mode · no hand';$('status-dot').classList.toggle('live',!!data?.tracking);}
function notice(msg){$('notice').textContent=msg;}
function updateResize(){const w=sceneContainer.clientWidth,h=sceneContainer.clientHeight;camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h);}
window.addEventListener('resize',updateResize);updateResize();
xrManager=new XRManager(renderer,scene,camera,(s)=>{$('xr-state').textContent=s;notice(s);},updateUI);
$('enter-vr').addEventListener('click',async()=>{try{if(desktopHands?.running)desktopHands.stop();$('stop-camera').disabled=true;$('start-camera').disabled=false;$('camera-section').hidden=true;await xrManager.enter();xrActive=true;$('xr-state').textContent='Active';xrBadge.textContent='VR active · pinch to move';}catch(err){notice(err.message||String(err));$('xr-state').textContent='Unavailable';console.error(err);}});
$('start-camera').addEventListener('click',async()=>{if(xrActive){notice('Exit VR before starting the desktop webcam.');return;}try{desktopHands=new DesktopHands(video,canvas,updateUI,notice);$('camera-section').hidden=false;await desktopHands.start();$('start-camera').disabled=true;$('stop-camera').disabled=false;}catch(err){notice(err.message||String(err));console.error(err);desktopHands?.stop();desktopHands=null;}});
$('stop-camera').addEventListener('click',()=>{desktopHands?.stop();desktopHands=null;$('start-camera').disabled=false;$('stop-camera').disabled=true;notice('Camera stopped');});
$('reset-position').addEventListener('click',()=>{if(xrActive){model.position.set(0,0,0);model.rotation.set(0,0,0);}else locomotion.reset();updateUI({gesture:null,tracking:false,hand:null});notice('Position reset');});
renderer.setAnimationLoop((time,frame)=>{const dt=(time-lastTime)/1000;lastTime=time;if(frame&&xrActive)xrManager.update(frame);else if(desktopHands?.running)desktopHands.process();locomotion.update(dt,xrActive);renderer.render(scene,camera);fpsFrames++;fpsTime+=dt;if(fpsTime>=.5){fpsValue=fpsFrames/fpsTime;$('fps').textContent=fpsValue.toFixed(0);fpsFrames=0;fpsTime=0;}const speed=locomotion.forwardSpeed;$('speed').textContent=`${speed.toFixed(2)} m/s`;$('turn-rate').textContent=`${(locomotion.turnRate*180/Math.PI).toFixed(1)}°/s`;});
