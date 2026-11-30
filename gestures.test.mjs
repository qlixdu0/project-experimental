import test from 'node:test';
import assert from 'node:assert/strict';
import { GestureEngine, GESTURES } from '../js/gestures.js';

/**
 * Helper to synthesize a 21-point hand landmark skeleton with configurable tip distances.
 */
function createMockHand({
  scale = 1.0,
  indexDist = 1.0,
  ringDist = 1.0,
  pinkyDist = 1.0
} = {}) {
  const lm = Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 }));
  // Palm geometry: palmLength = 1.0 * scale, palmWidth = 1.0 * scale => handScale = scale
  lm[0] = { x: 0, y: 0, z: 0 };             // WRIST
  lm[9] = { x: 0, y: 1.0 * scale, z: 0 };   // MIDDLE_MCP
  lm[5] = { x: -0.5 * scale, y: 0.8 * scale, z: 0 }; // INDEX_MCP
  lm[17] = { x: 0.5 * scale, y: 0.8 * scale, z: 0 }; // PINKY_MCP

  // Thumb tip at origin reference
  lm[4] = { x: 0, y: 0.5 * scale, z: 0 };

  // Finger tips positioned at specified distances from thumb tip
  lm[8] = { x: indexDist * scale, y: 0.5 * scale, z: 0 };  // INDEX_TIP
  lm[16] = { x: ringDist * scale, y: 0.5 * scale, z: 0 };  // RING_TIP
  lm[20] = { x: pinkyDist * scale, y: 0.5 * scale, z: 0 }; // PINKY_TIP
  return lm;
}

test('Detects Thumb + Index pinch as WALK_FORWARD', () => {
  const engine = new GestureEngine({ pressThreshold: 0.30, releaseThreshold: 0.42 });
  const rightHand = createMockHand({ indexDist: 0.22 });
  const res = engine.update({ left: null, right: rightHand });

  assert.equal(res.gesture, GESTURES.WALK_FORWARD);
  assert.equal(res.activeHand, 'Right');
});

test('Detects Thumb + Pinky pinch as ROTATE_RIGHT', () => {
  const engine = new GestureEngine();
  const rightHand = createMockHand({ pinkyDist: 0.20 });
  const res = engine.update({ left: null, right: rightHand });

  assert.equal(res.gesture, GESTURES.ROTATE_RIGHT);
});

test('Detects Thumb + Ring pinch as ROTATE_LEFT', () => {
  const engine = new GestureEngine();
  const leftHand = createMockHand({ ringDist: 0.25 });
  const res = engine.update({ left: leftHand, right: null });

  assert.equal(res.gesture, GESTURES.ROTATE_LEFT);
  assert.equal(res.activeHand, 'Left');
});

test('Hysteresis holds gesture between pressThreshold and releaseThreshold', () => {
  const engine = new GestureEngine({ pressThreshold: 0.30, releaseThreshold: 0.42 });

  // Activate at 0.25 (< 0.30)
  let res = engine.update({ left: null, right: createMockHand({ indexDist: 0.25 }) });
  assert.equal(res.gesture, GESTURES.WALK_FORWARD);

  // Relax slightly to 0.38 (between 0.30 and 0.42) -> must remain active
  res = engine.update({ left: null, right: createMockHand({ indexDist: 0.38 }) });
  assert.equal(res.gesture, GESTURES.WALK_FORWARD);

  // Release past 0.45 (> 0.42) -> must stop immediately
  res = engine.update({ left: null, right: createMockHand({ indexDist: 0.45 }) });
  assert.equal(res.gesture, GESTURES.NONE);
});

test('Priority arbitration prevents conflict when multiple fingers pinch simultaneously', () => {
  const engine = new GestureEngine();
  // Both Index (walk) and Pinky (turn right) pinched simultaneously
  const hand = createMockHand({ indexDist: 0.20, pinkyDist: 0.18 });
  const res = engine.update({ left: null, right: hand });

  assert.equal(res.gesture, GESTURES.WALK_FORWARD);
});

test('Hand size normalization works identically for small and large hands', () => {
  const engine = new GestureEngine();
  const smallHand = createMockHand({ scale: 0.08, ringDist: 0.24 });
  const largeHand = createMockHand({ scale: 2.50, ringDist: 0.24 });

  assert.equal(engine.update({ left: smallHand, right: null }).gesture, GESTURES.ROTATE_LEFT);
  engine.reset();
  assert.equal(engine.update({ left: largeHand, right: null }).gesture, GESTURES.ROTATE_LEFT);
});

test('Immediately stops locomotion when hands leave camera/sensor view', () => {
  const engine = new GestureEngine();
  engine.update({ left: null, right: createMockHand({ indexDist: 0.15 }) });
  const lost = engine.update({ left: null, right: null });

  assert.equal(lost.gesture, GESTURES.NONE);
  assert.equal(lost.activeHand, 'None');
});
