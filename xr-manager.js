export class XRManager {
  /**
   * @param {THREE.WebGLRenderer} renderer
   * @param {HTMLButtonElement} enterVrBtn
   * @param {Object} callbacks
   * @param {Function} callbacks.onSessionStart
   * @param {Function} callbacks.onSessionEnd
   * @param {Function} callbacks.onStatusMessage
   */
  constructor(renderer, enterVrBtn, callbacks = {}) {
    this.renderer = renderer;
    this.enterVrBtn = enterVrBtn;
    this.callbacks = callbacks;

    this.currentSession = null;
    this.isSupported = false;

    this._bindEvents();
  }

  _bindEvents() {
    this.enterVrBtn.addEventListener('click', () => {
      if (this.currentSession) {
        this.endSession();
      } else {
        this.startSession();
      }
    });
  }

  /**
   * Checks WebXR `immersive-vr` availability on page load.
   */
  async init() {
    if (!('xr' in navigator)) {
      this.isSupported = false;
      this.enterVrBtn.textContent = 'WebXR Unavailable';
      this.enterVrBtn.disabled = true;
      return false;
    }

    try {
      this.isSupported = await navigator.xr.isSessionSupported('immersive-vr');
    } catch {
      this.isSupported = false;
    }

    if (this.isSupported) {
      this.enterVrBtn.textContent = 'Enter VR';
      this.enterVrBtn.disabled = false;
    } else {
      this.enterVrBtn.textContent = 'VR Headset Not Detected';
      this.enterVrBtn.disabled = true;
    }

    return this.isSupported;
  }

  /**
   * Launches an `immersive-vr` session with native hand tracking and floor reference fallbacks.
   */
  async startSession() {
    if (!this.isSupported || this.currentSession) return;

    const sessionInit = {
      optionalFeatures: ['hand-tracking', 'local-floor', 'bounded-floor']
    };

    try {
      const session = await navigator.xr.requestSession('immersive-vr', sessionInit);
      this.currentSession = session;

      // Configure reference space with graceful fallback chain
      await this._configureReferenceSpace(session);

      await this.renderer.xr.setSession(session);

      this.enterVrBtn.textContent = 'Exit VR';

      // Verify whether hand-tracking was granted by the runtime/headset
      const enabledFeatures = session.enabledFeatures;
      if (enabledFeatures && !enabledFeatures.has('hand-tracking')) {
        this.callbacks.onStatusMessage?.(
          'VR started, but Hand Tracking is disabled or unsupported on this device. Enable Hand Tracking in Quest Settings.',
          'error'
        );
      }

      session.addEventListener('end', () => this._handleSessionEnded(), { once: true });
      this.callbacks.onSessionStart?.(session);
    } catch (err) {
      this.callbacks.onStatusMessage?.(
        `Failed to start WebXR session: ${err.message}`,
        'error'
      );
    }
  }

  /**
   * Applies `local-floor` if available, falling back to `local` or `viewer`.
   */
  async _configureReferenceSpace(session) {
    const fallbacks = ['local-floor', 'local', 'viewer'];
    for (const spaceType of fallbacks) {
      try {
        await session.requestReferenceSpace(spaceType);
        this.renderer.xr.setReferenceSpaceType(spaceType);
        return spaceType;
      } catch {
        // Try next fallback reference space
      }
    }
    return 'local';
  }

  async endSession() {
    if (this.currentSession) {
      await this.currentSession.end();
    }
  }

  _handleSessionEnded() {
    this.currentSession = null;
    this.enterVrBtn.textContent = this.isSupported ? 'Enter VR' : 'VR Unavailable';
    this.callbacks.onSessionEnd?.();
  }
}
