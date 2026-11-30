import * as THREE from 'three';
import { GESTURES } from './gestures.js';

/**
 * 1:70 Architectural Scale Mathematics:
 * -------------------------------------
 * - Architectural model native scale: 1:70 (1 meter in real life = 1/70 = 0.0142857 scene units).
 * - Reference human height: 1.70 m  -> 1.70 / 70 ≈ 0.02429 model units.
 * - Reference human eye height: 1.60 m -> 1.60 / 70 ≈ 0.02286 model units.
 *
 * Why we NEVER multiply the XR camera or head pose by 1/70:
 * In WebXR, the headset reports real-world physical displacement and stereo IPD (~0.063 m)
 * in 1:1 meters. Multiplying the camera or head pose by 1/70 would either crush stereo IPD
 * or make a 1-meter physical step move 70 meters inside the building.
 *
 * Consistent Transformation Solution:
 * - The XR Player Rig (`playerRig`) lives in 1:1 physical meter space so Quest 3 head tracking
 *   and stereo rendering remain completely untouched and natural.
 * - The 1:70 architectural model (`worldGroup`) is scaled by `SCALE_FACTOR = 70` (converting
 *   1:70 model units into 1:1 human-scale meters).
 * - In Desktop mode (where there is no physical headset height), the camera sits at
 *   `REFERENCE_EYE_HEIGHT_METERS = 1.60` m inside the rig, which corresponds to exact
 *   `1.60 / 70 ≈ 0.02286` units inside the 1:70 architectural model.
 * - In Quest 3 VR mode (`local-floor`), the user's real physical standing/seated eye height
 *   naturally places their eyes at human scale inside the 1:70 architecture!
 */
export const SCALE_DENOMINATOR = 70;
export const SCALE_RATIO = 1 / SCALE_DENOMINATOR;
export const REFERENCE_HUMAN_HEIGHT_M = 1.70;
export const REFERENCE_EYE_HEIGHT_M = 1.60;
export const SCALED_EYE_HEIGHT_UNITS = REFERENCE_EYE_HEIGHT_M * SCALE_RATIO; // ≈ 0.02286

export class LocomotionController {
  /**
   * @param {THREE.Group} playerRig  Parent group holding camera and XR hand models (1:1 meters)
   * @param {THREE.Camera} camera    Active perspective/XR camera
   * @param {Object} options
   */
  constructor(playerRig, camera, options = {}) {
    this.playerRig = playerRig;
    this.camera = camera;

    // Human-scale walking and turning speeds (in 1:1 meters/sec and radians/sec)
    this.walkSpeedMetersPerSec = options.walkSpeed ?? 2.4;      // Brisk architectural walkthrough pace
    this.turnSpeedRadPerSec = options.turnSpeed ?? THREE.MathUtils.degToRad(55); // Smooth 55 deg/s yaw

    this.spawnPosition = options.spawnPosition?.clone() ?? new THREE.Vector3(0, 0, 12);
    this.spawnYaw = options.spawnYaw ?? 0;

    // Reusable scratch vectors to eliminate per-frame GC allocations
    this._forwardDir = new THREE.Vector3();
    this._headWorldQuat = new THREE.Quaternion();
    this._headWorldPos = new THREE.Vector3();
    this._pivotOffset = new THREE.Vector3();

    // Live telemetry
    this.currentForwardSpeed = 0;
    this.currentRotationSpeedDeg = 0;
    this.isXRActive = false;

    this.resetPosition();
  }

  /**
   * Configures camera offset when switching between Desktop and WebXR modes.
   * Never overrides Quest 3's physical floor-relative tracking.
   */
  setXRMode(isXR) {
    this.isXRActive = isXR;
    if (!isXR) {
      // Desktop mode: simulate standing human eye height (1.60m = 0.02286 in 1:70 units)
      this.camera.position.set(0, REFERENCE_EYE_HEIGHT_M, 0);
      this.camera.rotation.set(0, 0, 0);
    } else {
      // VR mode: reset local camera offset so WebXR `local-floor` drives exact physical head height
      this.camera.position.set(0, 0, 0);
      this.camera.rotation.set(0, 0, 0);
    }
  }

  /**
   * Resets player position and orientation to the architectural entrance.
   */
  resetPosition() {
    this.playerRig.position.copy(this.spawnPosition);
    this.playerRig.rotation.set(0, this.spawnYaw, 0);
    this.currentForwardSpeed = 0;
    this.currentRotationSpeedDeg = 0;
    this.setXRMode(this.isXRActive);
  }

  /**
   * Updates player rig transform based on the active pinch gesture.
   * Frame-rate independent via deltaTime (clamped to prevent huge jumps on tab switch).
   *
   * @param {string} gesture    GESTURES enum value
   * @param {number} deltaTime  Seconds since previous frame
   * @param {THREE.WebGLRenderer} renderer
   */
  update(gesture, deltaTime, renderer) {
    const dt = Math.min(Math.max(deltaTime, 0), 0.1);

    this.currentForwardSpeed = 0;
    this.currentRotationSpeedDeg = 0;

    if (gesture === GESTURES.NONE || dt === 0) {
      return;
    }

    // Retrieve the active camera (XR array camera when in VR, standard camera on desktop)
    const activeCam = (this.isXRActive && renderer.xr.isPresenting)
      ? renderer.xr.getCamera()
      : this.camera;

    if (gesture === GESTURES.WALK_FORWARD) {
      // Extract horizontal gaze vector from head orientation, ignoring pitch/roll
      activeCam.getWorldQuaternion(this._headWorldQuat);
      this._forwardDir.set(0, 0, -1).applyQuaternion(this._headWorldQuat);
      this._forwardDir.y = 0;

      if (this._forwardDir.lengthSq() > 1e-6) {
        this._forwardDir.normalize();
        const step = this.walkSpeedMetersPerSec * dt;
        this.playerRig.position.addScaledVector(this._forwardDir, step);
        this.currentForwardSpeed = this.walkSpeedMetersPerSec;
      }
    } else if (gesture === GESTURES.ROTATE_RIGHT || gesture === GESTURES.ROTATE_LEFT) {
      const sign = gesture === GESTURES.ROTATE_LEFT ? 1 : -1;
      const yawDelta = sign * this.turnSpeedRadPerSec * dt;

      // Rotate around the user's current head XZ position on the world Y axis
      // so turning in place feels natural even if the user stepped off-center in their room.
      activeCam.getWorldPosition(this._headWorldPos);
      this._pivotOffset.subVectors(this.playerRig.position, this._headWorldPos);
      this._pivotOffset.y = 0;
      this._pivotOffset.applyAxisAngle(THREE.Object3D.DEFAULT_UP, yawDelta);

      this.playerRig.position.x = this._headWorldPos.x + this._pivotOffset.x;
      this.playerRig.position.z = this._headWorldPos.z + this._pivotOffset.z;
      this.playerRig.rotateOnWorldAxis(THREE.Object3D.DEFAULT_UP, yawDelta);

      this.currentRotationSpeedDeg = THREE.MathUtils.radToDeg(this.turnSpeedRadPerSec) * sign;
    }
  }
}
