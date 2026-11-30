import * as THREE from 'three';

/**
 * Mapping from our 21-point canonical landmark indices to WebXR XRHand joint names.
 * Matches MediaPipe Hand Landmarker topology 1:1.
 */
const XR_TO_CANONICAL_JOINTS = [
  'wrist',                     // 0: WRIST
  'thumb-metacarpal',          // 1: THUMB_CMC
  'thumb-phalanx-proximal',    // 2: THUMB_MCP
  'thumb-phalanx-distal',      // 3: THUMB_IP
  'thumb-tip',                 // 4: THUMB_TIP
  'index-finger-metacarpal',   // 5: INDEX_FINGER_MCP
  'index-finger-phalanx-proximal',     // 6: INDEX_FINGER_PIP
  'index-finger-phalanx-intermediate', // 7: INDEX_FINGER_DIP
  'index-finger-tip',          // 8: INDEX_FINGER_TIP
  'middle-finger-metacarpal',  // 9: MIDDLE_FINGER_MCP
  'middle-finger-phalanx-proximal',    // 10: MIDDLE_FINGER_PIP
  'middle-finger-phalanx-intermediate',// 11: MIDDLE_FINGER_DIP
  'middle-finger-tip',         // 12: MIDDLE_FINGER_TIP
  'ring-finger-metacarpal',    // 13: RING_FINGER_MCP
  'ring-finger-phalanx-proximal',      // 14: RING_FINGER_PIP
  'ring-finger-phalanx-intermediate',  // 15: RING_FINGER_DIP
  'ring-finger-tip',           // 16: RING_FINGER_TIP
  'pinky-finger-metacarpal',   // 17: PINKY_MCP
  'pinky-finger-phalanx-proximal',     // 18: PINKY_PIP
  'pinky-finger-phalanx-intermediate', // 19: PINKY_DIP
  'pinky-finger-tip'           // 20: PINKY_TIP
];

export class WebXRHandTracker {
  /**
   * @param {THREE.WebGLRenderer} renderer
   * @param {THREE.Group} playerRig
   */
  constructor(renderer, playerRig) {
    this.renderer = renderer;
    this.playerRig = playerRig;

    this.handControllers = [
      this.renderer.xr.getHand(0),
      this.renderer.xr.getHand(1)
    ];

    this.handednessMap = new Map();
    this.jointMeshes = new Map();

    // Shared geometry/materials for low draw-call joint rendering in VR
    this._jointGeo = new THREE.SphereGeometry(0.008, 8, 8);
    this._defaultMat = new THREE.MeshStandardMaterial({
      color: 0x60a5fa,
      roughness: 0.4,
      metalness: 0.1
    });
    this._pinchTipMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x059669,
      emissiveIntensity: 0.6
    });

    this._initHands();
  }

  _initHands() {
    this.handControllers.forEach((handObj, index) => {
      this.playerRig.add(handObj);

      // Build lightweight instanced/pooled joint spheres for visual presence in VR
      const spheres = XR_TO_CANONICAL_JOINTS.map((_, jIdx) => {
        const isActionTip = jIdx === 4 || jIdx === 8 || jIdx === 16 || jIdx === 20;
        const mesh = new THREE.Mesh(
          this._jointGeo,
          isActionTip ? this._pinchTipMat : this._defaultMat
        );
        mesh.visible = false;
        handObj.add(mesh);
        return mesh;
      });
      this.jointMeshes.set(handObj, spheres);

      handObj.addEventListener('connected', (event) => {
        const handedness = event.data?.handedness; // 'left' or 'right'
        if (handedness === 'left' || handedness === 'right') {
          this.handednessMap.set(handObj, handedness);
        } else {
          this.handednessMap.set(handObj, index === 0 ? 'left' : 'right');
        }
      });

      handObj.addEventListener('disconnected', () => {
        this.handednessMap.delete(handObj);
        spheres.forEach((s) => { s.visible = false; });
      });
    });
  }

  /**
   * Reads native WebXR hand joint poses on every XR animation frame.
   * @param {XRFrame} xrFrame
   * @returns {{ left: Array|null, right: Array|null, anyTracked: boolean }}
   */
  update(xrFrame) {
    const result = { left: null, right: null, anyTracked: false };
    const session = this.renderer.xr.getSession();
    const refSpace = this.renderer.xr.getReferenceSpace();

    if (!xrFrame || !session || !refSpace) {
      return result;
    }

    for (const inputSource of session.inputSources) {
      if (!inputSource.hand) continue;

      const side = inputSource.handedness;
      if (side !== 'left' && side !== 'right') continue;

      const landmarks = new Array(XR_TO_CANONICAL_JOINTS.length);
      let validJoints = 0;

      // Find matching Three.js hand group for visual joint updates
      let matchingSpheres = null;
      for (const [handObj, mappedSide] of this.handednessMap.entries()) {
        if (mappedSide === side) {
          matchingSpheres = this.jointMeshes.get(handObj);
          break;
        }
      }

      for (let i = 0; i < XR_TO_CANONICAL_JOINTS.length; i++) {
        const jointName = XR_TO_CANONICAL_JOINTS[i];
        const jointSpace = inputSource.hand.get(jointName);
        if (!jointSpace) continue;

        const jointPose = xrFrame.getJointPose(jointSpace, refSpace);
        if (jointPose) {
          const { x, y, z } = jointPose.transform.position;
          landmarks[i] = { x, y, z };
          validJoints++;

          if (matchingSpheres && matchingSpheres[i]) {
            matchingSpheres[i].position.set(x, y, z);
            matchingSpheres[i].visible = true;
          }
        } else if (matchingSpheres && matchingSpheres[i]) {
          matchingSpheres[i].visible = false;
        }
      }

      if (validJoints === XR_TO_CANONICAL_JOINTS.length) {
        result[side] = landmarks;
        result.anyTracked = true;
      }
    }

    return result;
  }

  dispose() {
    this._jointGeo.dispose();
    this._defaultMat.dispose();
    this._pinchTipMat.dispose();
  }
}
