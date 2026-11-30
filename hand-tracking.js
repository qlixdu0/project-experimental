import {GestureEngine, normalizedPinchDistances} from './gestures.js';
const JOINTS=['thumb-tip','index-finger-tip','middle-finger-tip','ring-finger-tip','pinky-finger-tip','wrist'];
export class XRHandTracker {
  constructor(){this.engine=new GestureEngine();this.latest={gesture:null,hand:null,tracking:false};}
  getJoint(hand,name,frame,space){try{return frame.getJointPose(hand.get(name),space)?.transform?.position||null;}catch{return null;}}
  update(frame,referenceSpace,inputs) {
    const candidates=[];
    for(const source of inputs||[]){
      if(!source.hand)continue;const j={};for(const name of JOINTS)j[name]=this.getJoint(source.hand,name,frame,referenceSpace);
      const t=j['thumb-tip'],idx=j['index-finger-tip'],ring=j['ring-finger-tip'],pinky=j['pinky-finger-tip'],wrist=j.wrist,middle=j['middle-finger-tip'];
      if(!t||!idx||!ring||!pinky||!wrist||!middle)continue;
      const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),span=dist(wrist,middle);
      const d=normalizedPinchDistances({index:dist(t,idx),ring:dist(t,ring),pinky:dist(t,pinky)},span);
      const gesture=this.engine.update(d);if(gesture)candidates.push({gesture,hand:source.handedness||'hand'});
    }
    const unique=new Set(candidates.map(c=>c.gesture));
    if(unique.size===1){const gesture=candidates[0].gesture;this.latest={gesture,hand:candidates.length>1?'Both hands':candidates[0].hand,tracking:true};}
    else this.latest={gesture:null,hand:candidates.length>1?'Both hands (conflicting)':'—',tracking:(inputs||[]).some(s=>!!s.hand)};
    return this.latest;
  }
  reset(){this.engine.reset();this.latest={gesture:null,hand:null,tracking:false};}
}
