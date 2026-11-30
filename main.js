import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

import { GestureEngine, GESTURES } from './gestures.js';
import {
  LocomotionController,
  SCALE_DENOMINATOR,
  REFERENCE_EYE_HEIGHT_M,
  SCALED_EYE_HEIGHT_UNITS
} from './locomotion.js';
import { WebXRHandTracker } from './hand-tracking.js';
import { DesktopHandTracker } from './desktop-hands.js';
import { XRManager } from './xr-manager.js';

class WebXRArchitecturalApp {
  constructor() {
    this.container = document.getElementById('canvas-container');
    this.banner = document.getElementById('status-banner');

    // UI Buttons
    this.btnEnterVr = document.getElementById('btn-enter-vr');
    this.btnStartCam = document.getElementById('btn-start-cam');
    this.btnStopCam = document.getElementById('btn-stop-cam');
    this.btnResetPos = document.getElementById('btn-reset-pos');

    // Debug Telemetry Elements
    this.ui = {
      xr: document.getElementById('stat-xr'),
      tracking: document.getElementById('stat-tracking'),
      hand: document.getElementById('stat-hand'),
      gesture: document.getElementById('stat-gesture'),
      fwdSpeed: document.getElementById('stat-fwd-speed'),
      rotSpeed: document.getElementById('stat-rot-speed'),
      scale: document.getElementById('stat-scale'),
      fps: document.getElementById('stat-fps')
    };

    this._initRendererAndScene();
    this._buildArchitecturalScene();
    this._buildVRStatusHUD();

    // Core Subsystems
    this.gestureEngine = new GestureEngine({
      pressThreshold: 0.30,
      releaseThreshold: 0.42
    });

    this.locomotion = new LocomotionController(this.playerRig, this.camera, {
      walkSpeed: 2.5,
      turnSpeed: THREE.MathUtils.degToRad(55),
      spawnPosition: new THREE.Vector3(0, 0, 14),
      spawnYaw: 0
    });

    this.xrHandTracker = new WebXRHandTracker(this.renderer, this.playerRig);
    this.desktopHandTracker = new DesktopHandTracker(
      document.getElementById('webcam-video'),
      document.getElementById('webcam-overlay'),
      document.getElementById('webcam-wrapper')
    );

    this.xrManager = new XRManager(this.renderer, this.btnEnterVr, {
      onSessionStart: () => this._onVRSessionStart(),
      onSessionEnd: () => this._onVRSessionEnd(),
      onStatusMessage: (msg, type) => this.showBanner(msg, type)
    });

    // Timing & FPS tracking
    this.lastFrameTime = performance.now();
    this.fpsFrames = 0;
    this.fpsLastSample = performance.now();

    this._bindUI();
    this.xrManager.init();
    this.renderer.setAnimationLoop((time, xrFrame) => this._animate(time, xrFrame));
  }

  _initRendererAndScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0f172a);
    this.scene.fog = new THREE.FogExp2(0x0f172a, 0.012);

    this.camera = new THREE.PerspectiveCamera(
      65,
      window.innerWidth / window.innerHeight,
      0.05,
      250
    );

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.xr.enabled = true;
    this.container.appendChild(this.renderer.domElement);

    // Player Rig operates in 1:1 physical meters so XR head tracking stays untouched
    this.playerRig = new THREE.Group();
    this.playerRig.name = 'XRPlayerRig';
    this.playerRig.add(this.camera);
    this.scene.add(this.playerRig);

    // Optional mouse-look fallback on desktop when hands aren't used
    this.orbitControls = new OrbitControls(this.camera, this.renderer.domElement);
    this.orbitControls.enableDamping = true;
    this.orbitControls.enablePan = false;
    this.orbitControls.enableZoom = false;
    this.orbitControls.target.set(0, REFERENCE_EYE_HEIGHT_M, 12);

    // Lighting (minimal draw calls: 1 hemisphere + 1 directional)
    const hemiLight = new THREE.HemisphereLight(0xe2e8f0, 0x1e293b, 1.15);
    this.scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 1.1);
    dirLight.position.set(18, 32, 15);
    this.scene.add(dirLight);

    window.addEventListener('resize', () => this._onResize());
  }

  /**
   * Builds the 1:70 scale architectural test space.
   * All architectural geometry is authored in 1:70 scale units inside `modelRoot1to70`
   * (where 1.70m human = 0.02429 units, 3.0m ceiling = 0.04286 units),
   * and `modelRoot1to70` is scaled by `SCALE_DENOMINATOR = 70` to align with 1:1 XR space.
   */
  _buildArchitecturalScene() {
    this.modelRoot1to70 = new THREE.Group();
    this.modelRoot1to70.name = 'ArchitecturalModel_1_to_70';
    this.modelRoot1to70.scale.setScalar(SCALE_DENOMINATOR);
    this.scene.add(this.modelRoot1to70);

    const S = 1 / SCALE_DENOMINATOR; // Helper to author dimensions in 1:70 model units

    // 1. Floor & Architectural Grid (60m x 60m real-world equivalent)
    const floorGeo = new THREE.PlaneGeometry(60 * S, 60 * S);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.85
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    this.modelRoot1to70.add(floor);

    const grid = new THREE.GridHelper(60 * S, 60, 0x3b82f6, 0x334155);
    grid.position.y = 0.002 * S;
    this.modelRoot1to70.add(grid);

    // Shared materials to minimize Quest 3 draw calls
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.7 });
    const accentWallMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6 });
    const boxMatA = new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.5 });
    const boxMatB = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5 });
    const scaleRefMat = new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.4 });

    const addBox = (wM, hM, dM, xM, yM, zM, mat) => {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(wM * S, hM * S, dM * S),
        mat
      );
      mesh.position.set(xM * S, yM * S, zM * S);
      this.modelRoot1to70.add(mesh);
      return mesh;
    };

    // 2. Perimeter Walls (Height: 3.6m) & Architectural Doorway (Width: 2.2m, Height: 2.4m)
    const wallH = 3.6;
    // North wall (with doorway opening at x = 0, z = 0)
    addBox(12, wallH, 0.3, -7.1, wallH / 2, 0, wallMat); // Left of doorway
    addBox(12, wallH, 0.3, 7.1, wallH / 2, 0, wallMat);  // Right of doorway
    addBox(2.2, 1.2, 0.3, 0, 3.0, 0, accentWallMat);     // Doorway lintel (2.4m to 3.6m)

    // Side corridor walls
    addBox(0.3, wallH, 32, -13, wallH / 2, 2, wallMat);
    addBox(0.3, wallH, 32, 13, wallH / 2, 2, wallMat);
    // Far gallery wall
    addBox(26.3, wallH, 0.3, 0, wallH / 2, -14, wallMat);

    // 3. Multi-Height Architectural Massing Blocks (for vertical scale perception)
    addBox(1.6, 0.45, 1.6, -4.5, 0.225, 6, boxMatA);   // Bench height (0.45m)
    addBox(1.8, 1.10, 1.8, -4.5, 0.55, 2.5, boxMatB);  // Counter height (1.10m)
    addBox(2.0, 2.20, 2.0, 4.5, 1.10, 4.5, boxMatA);   // Tall partition (2.20m)
    addBox(2.4, 3.20, 2.4, 5.0, 1.60, -6.5, boxMatB);  // Mezzanine column (3.20m)

    // 4. 1:70 Human Scale Reference Markers (1.70m silhouette + 1.60m eye-level bar)
    const refX = -2.2;
    const refZ = 8.0;
    addBox(0.45, 1.70, 0.25, refX, 0.85, refZ, scaleRefMat); // 1.70m reference human
    addBox(0.65, 0.04, 0.35, refX, 1.60, refZ, boxMatB);     // 1.60m eye-level indicator

    // 5. Directional Floor Arrows / Wayfinding Strips
    const arrowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    for (let z = 11; z >= -10; z -= 3.5) {
      const strip = new THREE.Mesh(
        new THREE.PlaneGeometry(0.35 * S, 1.2 * S),
        arrowMat
      );
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(0, 0.005 * S, z * S);
      this.modelRoot1to70.add(strip);
    }
  }

  /**
   * Modular glTF / GLB loader for custom 1:70 architectural models.
   * Any loaded model is placed inside `modelRoot1to70` so 1:70 scaling applies automatically.
   *
   * @param {string} url Relative path or URL to a .glb/.gltf model
   */
  async loadArchitecturalModel(url) {
    const loader = new GLTFLoader();
    return new Promise((resolve, reject) => {
      loader.load(
        url,
        (gltf) => {
          this.modelRoot1to70.add(gltf.scene);
          resolve(gltf.scene);
        },
        undefined,
        (err) => reject(err)
      );
    });
  }

  /**
   * Lightweight, non-intrusive 3D status HUD attached low in the VR peripheral view.
   * Confirms active gesture and locomotion state inside the Quest 3 headset.
   */
  _buildVRStatusHUD() {
    this.vrHudCanvas = document.createElement('canvas');
    this.vrHudCanvas.width = 512;
    this.vrHudCanvas.height = 128;
    this.vrHudCtx = this.vrHudCanvas.getContext('2d');

    this.vrHudTexture = new THREE.CanvasTexture(this.vrHudCanvas);
    const hudMat = new THREE.MeshBasicMaterial({
      map: this.vrHudTexture,
      transparent: true,
      depthTest: false
    });

    this.vrHudMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.09), hudMat);
    // Positioned low and slightly ahead in camera space so it never blocks central vision
    this.vrHudMesh.position.set(0, -0.34, -0.85);
    this.vrHudMesh.rotation.x = -0.32;
    this.vrHudMesh.visible = false;
    this.camera.add(this.vrHudMesh);
    this._lastHudSignature = '';
  }

  _updateVRStatusHUD(gesture, activeHand) {
    if (!this.vrHudMesh.visible) return;
    const signature = `${gesture}|${activeHand}`;
    if (signature === this._lastHudSignature) return;
    this._lastHudSignature = signature;

    const ctx = this.vrHudCtx;
    ctx.clearRect(0, 0, 512, 128);

    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    ctx.beginPath();
    ctx.roundRect(8, 8, 496, 112, 20);
    ctx.fill();

    ctx.strokeStyle = gesture === GESTURES.NONE ? 'rgba(148,163,184,0.4)' : '#10b981';
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(`GESTURE: ${gesture}`, 32, 56);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '22px monospace';
    ctx.fillText(`Hand: ${activeHand} | Scale 1:70`, 32, 96);

    this.vrHudTexture.needsUpdate = true;
  }

  _bindUI() {
    this.btnStartCam.addEventListener('click', async () => {
      this.hideBanner();
      this.btnStartCam.disabled = true;
      try {
        await this.desktopHandTracker.start();
        this.btnStopCam.disabled = false;
      } catch (err) {
        this.btnStartCam.disabled = false;
        this.showBanner(err.message, 'error');
      }
    });

    this.btnStopCam.addEventListener('click', () => {
      this.desktopHandTracker.stop();
      this.gestureEngine.reset();
      this.btnStartCam.disabled = false;
      this.btnStopCam.disabled = true;
    });

    this.btnResetPos.addEventListener('click', () => {
      this.locomotion.resetPosition();
      if (!this.renderer.xr.isPresenting) {
        this.orbitControls.target.set(0, REFERENCE_EYE_HEIGHT_M, 12);
      }
    });
  }

  _onVRSessionStart() {
    // Prevent desktop webcam processing from conflicting with Quest 3 WebXR hand tracking
    if (this.desktopHandTracker.isRunning) {
      this.desktopHandTracker.stop();
      this.btnStartCam.disabled = false;
      this.btnStopCam.disabled = true;
    }

    this.gestureEngine.reset();
    this.orbitControls.enabled = false;
    this.locomotion.setXRMode(true);
    this.vrHudMesh.visible = true;
    this.ui.xr.textContent = 'Active (Immersive VR)';
    this.hideBanner();
  }

  _onVRSessionEnd() {
    this.gestureEngine.reset();
    this.locomotion.setXRMode(false);
    this.vrHudMesh.visible = false;
    this.orbitControls.enabled = true;
    this.orbitControls.target.set(
      this.playerRig.position.x,
      REFERENCE_EYE_HEIGHT_M,
      this.playerRig.position.z - 2
    );
    this.ui.xr.textContent = 'Inactive (Desktop)';
  }

  showBanner(message, type = 'error') {
    this.banner.textContent = message;
    this.banner.classList.toggle('info', type === 'info');
    this.banner.classList.remove('hidden');
  }

  hideBanner() {
    this.banner.classList.add('hidden');
  }

  _onResize() {
    if (this.renderer.xr.isPresenting) return;
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  _animate(timestampMs, xrFrame) {
    const deltaTime = (timestampMs - this.lastFrameTime) * 0.001;
    this.lastFrameTime = timestampMs;

    const isPresenting = this.renderer.xr.isPresenting;

    // 1. Gather hand landmarks from active source (WebXR native in VR, MediaPipe on Desktop)
    let handsData = { left: null, right: null, anyTracked: false };
    let trackingStatus = 'Idle';

    if (isPresenting) {
      handsData = this.xrHandTracker.update(xrFrame);
      trackingStatus = handsData.anyTracked ? 'WebXR Hand Tracking' : 'Searching Hands (VR)';
    } else if (this.desktopHandTracker.isRunning) {
      handsData = this.desktopHandTracker.update(timestampMs);
      trackingStatus = handsData.anyTracked ? 'MediaPipe Webcam' : 'Searching Hands (Cam)';
    }

    // 2. Run unified gesture engine
    const { gesture, activeHand } = this.gestureEngine.update(handsData);

    // 3. Apply frame-rate independent locomotion & rotation
    this.locomotion.update(gesture, deltaTime, this.renderer);

    if (!isPresenting && this.orbitControls.enabled) {
      // Keep orbit target aligned with player rig translation
      this.orbitControls.update();
    }

    // 4. Update VR peripheral HUD and desktop telemetry
    this._updateVRStatusHUD(gesture, activeHand);
    this._updateTelemetry(timestampMs, trackingStatus, activeHand, gesture);

    // 5. Render scene
    this.renderer.render(this.scene, this.camera);
  }

  _updateTelemetry(timestampMs, trackingStatus, activeHand, gesture) {
    this.fpsFrames++;
    if (timestampMs - this.fpsLastSample >= 500) {
      const fps = Math.round((this.fpsFrames * 1000) / (timestampMs - this.fpsLastSample));
      this.ui.fps.textContent = `${fps} FPS`;
      this.fpsFrames = 0;
      this.fpsLastSample = timestampMs;
    }

    this.ui.tracking.textContent = trackingStatus;
    this.ui.hand.textContent = activeHand;
    this.ui.gesture.textContent = gesture;
    this.ui.fwdSpeed.textContent = `${this.locomotion.currentForwardSpeed.toFixed(2)} m/s`;
    this.ui.rotSpeed.textContent = `${this.locomotion.currentRotationSpeedDeg.toFixed(1)} deg/s`;
    this.ui.scale.textContent = `1:${SCALE_DENOMINATOR} (${SCALED_EYE_HEIGHT_UNITS.toFixed(4)}u)`;
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.app = new WebXRArchitecturalApp();
});
