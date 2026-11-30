/**
 * Shared Gesture Recognition Engine
 * Works identically for WebXR Hand Tracking (Quest 3) and MediaPipe Landmarker (Desktop).
 *
 * Normalized Hand Landmark Contract (21 joints, compatible with MediaPipe & WebXR mapping):
 *  0: WRIST
 *  4: THUMB_TIP
 *  5: INDEX_FINGER_MCP
 *  8: INDEX_FINGER_TIP
 *  9: MIDDLE_FINGER_MCP
 * 16: RING_FINGER_TIP
 * 17: PINKY_MCP
 * 20: PINKY_TIP
 */

export const GESTURES = Object.freeze({
  NONE: 'NONE',
  WALK_FORWARD: 'WALK_FORWARD',   // Thumb + Index pinch
  ROTATE_RIGHT: 'ROTATE_RIGHT',   // Thumb + Pinky pinch
  ROTATE_LEFT: 'ROTATE_LEFT'      // Thumb + Ring pinch
});

/**
 * Priority order prevents accidental multi-pinch conflicts.
 * Walking takes highest priority, followed by right/left turning.
 */
const GESTURE_PRIORITY = [
  GESTURES.WALK_FORWARD,
  GESTURES.ROTATE_RIGHT,
  GESTURES.ROTATE_LEFT
];

export class GestureEngine {
  /**
   * @param {Object} options
   * @param {number} options.pressThreshold   Normalized distance to activate pinch (default 0.30)
   * @param {number} options.releaseThreshold Normalized distance to release pinch (default 0.42)
   */
  constructor(options = {}) {
    this.pressThreshold = options.pressThreshold ?? 0.30;
    this.releaseThreshold = options.releaseThreshold ?? 0.42;

    // Track per-hand active states for hysteresis
    this.handStates = {
      left: { activeGesture: GESTURES.NONE, distances: {} },
      right: { activeGesture: GESTURES.NONE, distances: {} }
    };

    this.currentGesture = GESTURES.NONE;
    this.activeHand = 'None';
  }

  reset() {
    this.handStates.left = { activeGesture: GESTURES.NONE, distances: {} };
    this.handStates.right = { activeGesture: GESTURES.NONE, distances: {} };
    this.currentGesture = GESTURES.NONE;
    this.activeHand = 'None';
  }

  /**
   * Euclidean 3D distance between two {x, y, z} points.
   */
  static distance3D(a, b) {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    const dz = (a.z ?? 0) - (b.z ?? 0);
    return Math.hypot(dx, dy, dz);
  }

  /**
   * Computes a scale-invariant anatomical hand size reference.
   * Uses palm length (wrist to middle MCP) + palm width (index MCP to pinky MCP)
   * so thresholds remain consistent across children, adults, and WebXR vs. MediaPipe spaces.
   */
  static computeHandScale(landmarks) {
    const wrist = landmarks[0];
    const indexMcp = landmarks[5];
    const middleMcp = landmarks[9];
    const pinkyMcp = landmarks[17];

    if (!wrist || !indexMcp || !middleMcp || !pinkyMcp) return 0;

    const palmLength = GestureEngine.distance3D(wrist, middleMcp);
    const palmWidth = GestureEngine.distance3D(indexMcp, pinkyMcp);
    return (palmLength + palmWidth) * 0.5;
  }

  /**
   * Evaluates a single hand's 21 landmarks with hysteresis and priority resolution.
   * @param {'left'|'right'} handedness
   * @param {Array<{x:number, y:number, z:number}>|null} landmarks
   * @returns {string} Resolved GESTURES enum value for this hand
   */
  evaluateHand(handedness, landmarks) {
    const state = this.handStates[handedness];
    if (!landmarks || landmarks.length < 21) {
      state.activeGesture = GESTURES.NONE;
      state.distances = {};
      return GESTURES.NONE;
    }

    const handScale = GestureEngine.computeHandScale(landmarks);
    if (handScale < 1e-5) {
      state.activeGesture = GESTURES.NONE;
      state.distances = {};
      return GESTURES.NONE;
    }

    const thumbTip = landmarks[4];
    const indexTip = landmarks[8];
    const ringTip = landmarks[16];
    const pinkyTip = landmarks[20];

    // Normalized pinch distances
    const distances = {
      [GESTURES.WALK_FORWARD]: GestureEngine.distance3D(thumbTip, indexTip) / handScale,
      [GESTURES.ROTATE_RIGHT]: GestureEngine.distance3D(thumbTip, pinkyTip) / handScale,
      [GESTURES.ROTATE_LEFT]: GestureEngine.distance3D(thumbTip, ringTip) / handScale
    };
    state.distances = distances;

    // 1. Check hysteresis retention for the currently held gesture
    if (state.activeGesture !== GESTURES.NONE) {
      const currentDist = distances[state.activeGesture];
      if (currentDist <= this.releaseThreshold) {
        // Still within release hysteresis band; keep active unless a higher-priority
        // gesture is explicitly pressed below pressThreshold.
        for (const candidate of GESTURE_PRIORITY) {
          if (candidate === state.activeGesture) break;
          if (distances[candidate] <= this.pressThreshold) {
            state.activeGesture = candidate;
            return candidate;
          }
        }
        return state.activeGesture;
      }
    }

    // 2. Evaluate fresh activation in strict priority order
    for (const candidate of GESTURE_PRIORITY) {
      if (distances[candidate] <= this.pressThreshold) {
        state.activeGesture = candidate;
        return candidate;
      }
    }

    state.activeGesture = GESTURES.NONE;
    return GESTURES.NONE;
  }

  /**
   * Updates gesture state across both left and right hands.
   * If both hands are tracked, priority arbitration picks the dominant command
   * (preferring right hand on equal priority ties).
   *
   * @param {{ left: Array|null, right: Array|null }} hands
   * @returns {{ gesture: string, activeHand: string, trackedHands: string[] }}
   */
  update(hands) {
    const trackedHands = [];
    if (hands?.left) trackedHands.push('Left');
    if (hands?.right) trackedHands.push('Right');

    // Immediately stop all motion if no hands are visible
    if (trackedHands.length === 0) {
      this.reset();
      return {
        gesture: GESTURES.NONE,
        activeHand: 'None',
        trackedHands
      };
    }

    const leftGesture = this.evaluateHand('left', hands.left);
    const rightGesture = this.evaluateHand('right', hands.right);

    let resolvedGesture = GESTURES.NONE;
    let resolvedHand = trackedHands.join(' + ');

    for (const candidate of GESTURE_PRIORITY) {
      if (rightGesture === candidate) {
        resolvedGesture = candidate;
        resolvedHand = 'Right';
        break;
      }
      if (leftGesture === candidate) {
        resolvedGesture = candidate;
        resolvedHand = 'Left';
        break;
      }
    }

    this.currentGesture = resolvedGesture;
    this.activeHand = resolvedHand;

    return {
      gesture: resolvedGesture,
      activeHand: resolvedHand,
      trackedHands
    };
  }
}
