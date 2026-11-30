import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

const MEDIAPIPE_WASM_URL =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm';
const HAND_LANDMARKER_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

// Connections for drawing the 21-point hand skeleton overlay
const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],       // Thumb
  [0, 5], [5, 6], [6, 7], [7, 8],       // Index
  [5, 9], [9, 10], [10, 11], [11, 12],  // Middle
  [9, 13], [13, 14], [14, 15], [15, 16],// Ring
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20] // Pinky & Palm
];

export class DesktopHandTracker {
  /**
   * @param {HTMLVideoElement} videoEl
   * @param {HTMLCanvasElement} canvasEl
   * @param {HTMLElement} wrapperEl
   */
  constructor(videoEl, canvasEl, wrapperEl) {
    this.video = videoEl;
    this.canvas = canvasEl;
    this.ctx = canvasEl.getContext('2d');
    this.wrapper = wrapperEl;

    this.landmarker = null;
    this.stream = null;
    this.isRunning = false;
    this.lastVideoTime = -1;
    this.latestHands = { left: null, right: null, anyTracked: false };
  }

  /**
   * Lazily initializes MediaPipe HandLandmarker model.
   */
  async _ensureModelLoaded() {
    if (this.landmarker) return;

    const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);
    this.landmarker = await HandLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: HAND_LANDMARKER_MODEL_URL,
        delegate: 'GPU'
      },
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.55,
      minHandPresenceConfidence: 0.55,
      minTrackingConfidence: 0.55
    });
  }

  /**
   * Requests explicit webcam permission and starts live MediaPipe tracking.
   */
  async start() {
    if (this.isRunning) return;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Webcam API (getUserMedia) is not supported in this browser.');
    }

    await this._ensureModelLoaded();

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: 'user'
        },
        audio: false
      });
    } catch (err) {
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        throw new Error('Camera permission denied. Please allow webcam access to use desktop hand tracking.');
      }
      throw new Error(`Unable to access webcam: ${err.message}`);
    }

    this.video.srcObject = this.stream;
    await new Promise((resolve) => {
      this.video.onloadedmetadata = () => {
        this.video.play();
        resolve();
      };
    });

    this.canvas.width = this.video.videoWidth || 640;
    this.canvas.height = this.video.videoHeight || 480;
    this.wrapper.classList.remove('hidden');
    this.isRunning = true;
    this.lastVideoTime = -1;
  }

  /**
   * Stops webcam stream and hides overlay cleanly.
   */
  stop() {
    this.isRunning = false;
    if (this.stream) {
      this.stream.getTracks().forEach((track) => track.stop());
      this.stream = null;
    }
    this.video.srcObject = null;
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.wrapper.classList.add('hidden');
    this.latestHands = { left: null, right: null, anyTracked: false };
  }

  /**
   * Processes current webcam frame if a new video frame is available.
   * @param {number} timestampMs
   * @returns {{ left: Array|null, right: Array|null, anyTracked: boolean }}
   */
  update(timestampMs) {
    if (!this.isRunning || !this.landmarker || this.video.readyState < 2) {
      return { left: null, right: null, anyTracked: false };
    }

    if (this.video.currentTime === this.lastVideoTime) {
      return this.latestHands;
    }
    this.lastVideoTime = this.video.currentTime;

    const results = this.landmarker.detectForVideo(this.video, timestampMs);
    const hands = { left: null, right: null, anyTracked: false };

    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    if (results.landmarks && results.landmarks.length > 0) {
      for (let i = 0; i < results.landmarks.length; i++) {
        const lm = results.landmarks[i];
        // MediaPipe reports handedness from camera perspective; flip for mirrored selfie webcam
        const rawCategory = results.handednesses?.[i]?.[0]?.categoryName?.toLowerCase();
        const side = rawCategory === 'left' ? 'right' : 'left';

        hands[side] = lm;
        hands.anyTracked = true;

        this._drawHandOverlay(lm, side);
      }
    }

    this.latestHands = hands;
    return hands;
  }

  _drawHandOverlay(landmarks, side) {
    const w = this.canvas.width;
    const h = this.canvas.height;

    // Draw bone segments
    this.ctx.strokeStyle = side === 'right' ? '#38bdf8' : '#c084fc';
    this.ctx.lineWidth = 2;
    this.ctx.beginPath();
    for (const [a, b] of HAND_CONNECTIONS) {
      const p1 = landmarks[a];
      const p2 = landmarks[b];
      this.ctx.moveTo(p1.x * w, p1.y * h);
      this.ctx.lineTo(p2.x * w, p2.y * h);
    }
    this.ctx.stroke();

    // Draw joints (highlight pinch action fingertips: 4=Thumb, 8=Index, 16=Ring, 20=Pinky)
    for (let i = 0; i < landmarks.length; i++) {
      const pt = landmarks[i];
      const isActionTip = i === 4 || i === 8 || i === 16 || i === 20;
      this.ctx.fillStyle = isActionTip ? '#10b981' : '#f8fafc';
      this.ctx.beginPath();
      this.ctx.arc(pt.x * w, pt.y * h, isActionTip ? 5 : 3, 0, Math.PI * 2);
      this.ctx.fill();
    }
  }
}
