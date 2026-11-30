// Run manually in a browser console after importing: import('./js/gesture-tests.js').then(m=>m.runGestureTests())
import {GestureEngine} from './gestures.js';
export function runGestureTests(){
 const e=new GestureEngine();const assert=(condition,message)=>{if(!condition)throw new Error('Gesture test failed: '+message);};
 assert(e.update({walk:.2,right:.8,left:.9})==='walk','pinch activation');
 assert(e.update({walk:.32,right:.8,left:.9})==='walk','hysteresis hold');
 assert(e.update({walk:.4,right:.8,left:.9})===null,'pinch release');
 assert(e.update({walk:.1,right:.1,left:.9})===null,'ambiguous simultaneous pinches stop');
 assert(e.update({walk:.8,right:.2,left:.9})==='right','right pinch');
 e.reset();assert(e.update({walk:.9,right:.9,left:.2})==='left','left pinch');
 console.info('Gesture tests passed');return true;
}
