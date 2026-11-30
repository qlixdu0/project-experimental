import * as THREE from 'three';
export class Locomotion {
  constructor(camera, scene, options={}) {
    this.camera=camera; this.scene=scene; this.speed=options.speed??0.65; this.turnSpeed=options.turnSpeed??1.15;
    this.gesture=null; this.forwardSpeed=0; this.turnRate=0; this.yaw=0;
  }
  setGesture(g){this.gesture=g;}
  update(dt, xrActive=false) {
    dt=Math.min(Math.max(dt,0),0.05);
    this.forwardSpeed=this.gesture==='walk'?this.speed:0;
    this.turnRate=this.gesture==='right'?this.turnSpeed:this.gesture==='left'?-this.turnSpeed:0;
    if(this.turnRate){
      if(xrActive){ this.scene.rotation.y += this.turnRate*dt; }
      else { this.camera.rotation.order='YXZ'; this.camera.rotation.y -= this.turnRate*dt; }
    }
    if(this.forwardSpeed){
      const direction=new THREE.Vector3(0,0,-1);
      if(xrActive){direction.applyQuaternion(this.camera.quaternion);direction.y=0;direction.normalize();direction.applyAxisAngle(new THREE.Vector3(0,1,0),this.scene.rotation.y);this.scene.position.addScaledVector(direction,this.forwardSpeed*dt);}
      else {direction.applyQuaternion(this.camera.quaternion);direction.y=0;direction.normalize();this.camera.position.addScaledVector(direction,this.forwardSpeed*dt);}
    }
  }
  reset(){this.gesture=null;this.forwardSpeed=0;this.turnRate=0;this.yaw=0;this.scene.position.set(0,0,0);this.scene.rotation.set(0,0,0);this.camera.position.set(0,1.6,5.2);this.camera.rotation.set(0,0,0);}
}
