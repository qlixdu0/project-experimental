import * as THREE from 'three';
import {XRHandTracker} from './hand-tracking.js';
export class XRManager {
 constructor(renderer,scene,camera,onState,onGesture){this.renderer=renderer;this.scene=scene;this.camera=camera;this.onState=onState;this.onGesture=onGesture;this.tracker=new XRHandTracker();this.session=null;this.referenceSpace=null;}
 async enter(){if(!navigator.xr)throw new Error('WebXR is not available in this browser. Open this page in a compatible Quest browser over HTTPS.');const supported=await navigator.xr.isSessionSupported('immersive-vr');if(!supported)throw new Error('immersive-vr is not supported on this device/browser.');
  this.session=await navigator.xr.requestSession('immersive-vr',{optionalFeatures:['hand-tracking','local-floor']});
  this.renderer.xr.enabled=true;await this.renderer.xr.setSession(this.session);this.referenceSpace=this.renderer.xr.getReferenceSpace();this.onState?.('VR session active · use hand pinches');this.session.addEventListener('end',()=>this.end());this.session.addEventListener('inputsourceschange',()=>{});
 }
 update(frame){if(!this.session||!frame)return;const space=this.renderer.xr.getReferenceSpace();const result=this.tracker.update(frame,space,this.session.inputSources);this.onGesture?.(result);}
 async end(){if(!this.session)return;const s=this.session;this.session=null;this.referenceSpace=null;this.tracker.reset();this.renderer.xr.enabled=false;this.onState?.('VR session ended');if(s&&s.end)try{await s.end();}catch{}}
}
