# WebXR Quest 3 — Hand Tracking VR Locomotion

Static browser project using Three.js, WebXR native hand joints in VR, and MediaPipe Hand Landmarker for desktop webcam tracking. No backend or build step.


## Run and publish

1. Upload the contents of this folder to a GitHub repository (keep the paths as shown).
2. In GitHub, open **Settings → Pages**, select the branch and root folder, then save.
3. Wait for deployment and open the HTTPS Pages URL.
4. On desktop, click **Start Camera** and allow camera permission. On Quest 3, open the same HTTPS page in Quest Browser and press **Enter VR**.

The app is static and uses pinned CDN imports. HTTPS is required for WebXR and camera APIs (localhost is permitted for local development). No npm install, bundler, server, or build is needed.


## Controls

- Thumb + index pinch: forward locomotion
- Thumb + pinky pinch: turn right
- Thumb + ring finger pinch: turn left
- No pinch: stop

Pinch distances are normalized by a palm reference distance. A press/release hysteresis pair reduces jitter. Only one pinch gesture is accepted at a time; simultaneous signals are treated as ambiguous and stop locomotion. Desktop tracking draws landmarks on the video overlay. The gesture engine is shared between desktop and XR data sources.


## Scale and XR head tracking

Scale ratio is **1:70**. Reference person height: **1.70 m**; reference eye height: **1.60 m**; eye-height value converted to model scale: `1.60 / 70 = 0.022857 m`.

XR head pose must not be multiplied by 1/70 or forced to that calculated eye height. Quest head pose is supplied by WebXR in tracking-space meters and remains under the runtime's tracking control. The reference eye-height number is a design annotation, not a camera-position override. A truly scale-model immersive view needs a deliberate scale-space strategy (for example, a separate transformed virtual reference-space or a locomotion multiplier) and trade-offs: transforming the scene can make it human-scale, while scaling tracking can amplify physical head movement and affect comfort. This starter keeps the real XR head tracking unchanged and provides gesture-driven artificial locomotion. The demo geometry is deliberately large enough to inspect in the preview; it is not a metrically accurate architectural 1:70 model yet.


## Architecture

- `js/main.js`: Three.js scene, UI, animation loop, controls
- `js/xr-manager.js`: immersive session lifecycle and XR frame routing
- `js/hand-tracking.js`: WebXR hand joint positions
- `js/gestures.js`: normalized pinch thresholds and priority / ambiguity rules
- `js/locomotion.js`: frame-rate independent motion
- `js/desktop-hands.js`: webcam + MediaPipe tracking and overlay

The `assets/models` folder is reserved for GLB/glTF files. To add a model loader, use Three.js `GLTFLoader` from the pinned addons CDN import and add the loaded scene under the architectural model group.


## Compatibility / caveats

- WebXR immersive-vr, Quest hand tracking, and optional `hand-tracking` / `local-floor` support depend on headset firmware, browser support, HTTPS, and permission settings.
- The code requests `hand-tracking` and `local-floor` as optional features; WebXR can provide a default reference-space fallback if `local-floor` is not available.
- Desktop webcam tracking requires camera permission. If permission is denied, a clear message is shown.
- CDN/network access is required on first load and during use.
- This project has **not been physically validated on a Quest 3 headset**. Test it on device and inspect browser console logs before treating it as production-ready.
- MediaPipe model files are fetched from Google's hosted model endpoint. Webcam video is handled locally in-browser and is not uploaded by this app.

## Gesture tuning

In `js/gestures.js`, `press` is the activation threshold and `release` is the release threshold. Distances are divided by palm span before comparison. Increase press/release thresholds slightly if pinch recognition is too strict, or lower them to reduce accidental activations. The starter uses a conservative threshold of `0.28` and release threshold `0.36`.

