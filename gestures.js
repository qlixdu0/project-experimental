/** Shared normalized pinch gesture engine. Desktop and XR feed the same fingertip distances. */
export class GestureEngine {
  constructor({press=0.28, release=0.36}={}) { this.press=press; this.release=release; this.active=null; }
  update(distances) {
    // Normalize each distance by palm span; caller supplies normalized values.
    const d=distances||{};
    const order=['walk','right','left'];
    const valid=order.filter(k=>Number.isFinite(d[k]));
    if(this.active && valid.includes(this.active) && d[this.active] < this.release) return this.active;
    this.active=null;
    const pressed=valid.filter(k=>d[k] < this.press);
    if(pressed.length===1) this.active=pressed[0];
    // Ambiguous simultaneous pinches intentionally yield no movement.
    return this.active;
  }
  reset(){this.active=null;}
}
export function normalizedPinchDistances(tips, palmSpan) {
  const span=Math.max(palmSpan||0.001,0.001);
  return {walk:tips.index/span,right:tips.pinky/span,left:tips.ring/span};
}
