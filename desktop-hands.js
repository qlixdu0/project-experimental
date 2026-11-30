import {GestureEngine, normalizedPinchDistances} from './gestures.js';
import {FilesetResolver,HandLandmarker} from '@mediapipe/tasks-vision';
const CONNECTIONS=[[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];
export class DesktopHands {
  constructor(video,canvas,onUpdate,onStatus){this.video=video;this.canvas=canvas;this.ctx=canvas.getContext('2d');this.onUpdate=onUpdate;this.onStatus=onStatus;this.landmarker=null;this.stream=null;this.running=false;this.engine=new GestureEngine();this.lastVideoTime=-1;this.lastResult=null;}
  async start(){
    if(!navigator.mediaDevices?.getUserMedia)throw new Error('Camera API unavailable. Use HTTPS or localhost.');
    this.onStatus?.('Requesting camera permission…');this.stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:640},height:{ideal:480}},audio:false});this.video.srcObject=this.stream;await this.video.play();
    const vision=await FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22/wasm');
    this.landmarker=await HandLandmarker.createFromOptions(vision,{baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',delegate:'GPU'},runningMode:'VIDEO',numHands:2});
    this.running=true;this.onStatus?.('Webcam hand tracking active');
  }
  process(){
    if(!this.running||!this.landmarker||this.video.readyState<2)return null;
    if(this.video.currentTime===this.lastVideoTime)return this.lastResult;this.lastVideoTime=this.video.currentTime;
    const result=this.landmarker.detectForVideo(this.video,performance.now());this.lastResult=result;this.draw(result);
    const hands=result.landmarks||[];if(!hands.length){this.engine.reset();this.onUpdate?.({gesture:null,hand:null,tracking:false});return null;}
    // Evaluate hand candidates. One hand must have only one pinch active; if multiple hands signal different gestures, stop to avoid ambiguity.
    const candidates=[];
    for(let i=0;i<hands.length;i++){
      const l=hands[i];if(l.length<21)continue;const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
      const span=Math.max(distance(l[0],l[9]),0.001);
      const d=normalizedPinchDistances({index:distance(l[4],l[8]),ring:distance(l[4],l[16]),pinky:distance(l[4],l[20])},span);
      const g=this.handEngines[i]?.update(d)??null;if(g)candidates.push({gesture:g,hand:result.handedness?.[i]?.[0]?.categoryName||`hand ${i+1}`,tracking:true});
    }
    const unique=new Set(candidates.map(c=>c.gesture));const output=unique.size===1&&candidates.length>0?{gesture:candidates[0].gesture,hand:candidates.length>1?'Both hands':candidates[0].hand,tracking:true}:{gesture:null,hand:hands.length>1?'Both hands (ambiguous)':result.handedness?.[0]?.[0]?.categoryName||'Hand',tracking:true};this.onUpdate?.(output);return output;
  }
  draw(result){const w=this.video.videoWidth||640,h=this.video.videoHeight||480;if(this.canvas.width!==w||this.canvas.height!==h){this.canvas.width=w;this.canvas.height=h;}this.ctx.clearRect(0,0,w,h);for(const hand of result.landmarks||[]){this.ctx.strokeStyle='#75e5c4';this.ctx.fillStyle='#ffffff';this.ctx.lineWidth=3;for(const [a,b] of CONNECTIONS){this.ctx.beginPath();this.ctx.moveTo(hand[a].x*w,hand[a].y*h);this.ctx.lineTo(hand[b].x*w,hand[b].y*h);this.ctx.stroke();}for(const p of hand){this.ctx.beginPath();this.ctx.arc(p.x*w,p.y*h,4,0,Math.PI*2);this.ctx.fill();}}}
  stop(){this.running=false;this.engine.reset();this.handEngines.forEach(e=>e.reset());this.landmarker?.close();this.landmarker=null;if(this.stream){for(const t of this.stream.getTracks())t.stop();this.stream=null;}this.video.pause();this.video.srcObject=null;this.ctx.clearRect(0,0,this.canvas.width,this.canvas.height);this.onUpdate?.({gesture:null,hand:null,tracking:false});this.onStatus?.('Camera stopped');}
}
