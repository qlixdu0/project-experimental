# WebXR Quest 3 — Hand Tracking VR Locomotion System (1:70 Scale)

## Project Goal

Develop a WebXR-based VR navigation system controlled by hand gestures that works on Meta Quest 3 and desktop browsers.

The project must be deployable through GitHub Pages and must not require a backend, server setup, or build process.

Users should be able to open the GitHub Pages URL in Quest 3 Browser, press **Enter VR**, enter the VR environment, and move through the scene using Meta Quest 3's native hand tracking.

## 1. Platforms and Technologies

- Create the 3D scene using Three.js.
- Start immersive VR sessions using the WebXR API.
- Use the native WebXR Hand Tracking API for Quest 3.
- Use MediaPipe Hand Landmarker with the webcam for desktop hand tracking.
- Use HTML5, CSS3, and JavaScript ES Modules.
- Build a static architecture compatible with HTTPS on GitHub Pages.
- Load required libraries through fixed-version CDN links.
- Do not use a backend, Node.js server, or mandatory build process.

## 2. VR Entry System

Provide a prominent **Enter VR** button on the page.

On Quest 3 Browser:
- Pressing Enter VR should start an immersive-vr session.
- Request `optionalFeatures: ['hand-tracking', 'local-floor']` and use an appropriate fallback for reference spaces when needed.
- Hand tracking must work without Quest controllers.
- Obtain the user's actual head position and rotation through WebXR.
- Head rotation should naturally change the viewing direction.
- Return to desktop mode cleanly when the VR session ends.

If hand tracking is unavailable, display a clear error or warning to the user.


## 3. Hand Tracking Controls

Detect hand gestures in real time and implement the following controls:


| Gesture | Function |
|---|---|
| Thumb + index finger pinch | Walk forward |
| Thumb + pinky pinch | Rotate right |
| Thumb + ring finger pinch | Rotate left |
| No pinch detected | Stop movement |

### Pinch Walk
- Calculate the distance between the thumb tip and index fingertip.
- Activate pinch when the distance is below a defined threshold.
- Move forward continuously while the pinch is held.
- Movement should follow the user's horizontal head-facing direction.
- Vertical head movement must not affect walking.
- Stop immediately when the pinch is released.
- Make movement frame-rate independent using `deltaTime`.

### Rotate Right
- Rotate right when the thumb and pinky fingertips are brought together.
- Apply a controlled, smooth right turn while the gesture is held.
- Rotation must occur around the world Y axis.

### Rotate Left
- Rotate left when the thumb and ring fingertips are brought together.
- Apply a controlled, smooth left turn while the gesture is held.
- Rotation must occur around the world Y axis.

### Gesture Detection Rules
- Prevent unintended movement when multiple pinches are detected simultaneously.
- Establish gesture priorities.
- Use hysteresis (different activation and release thresholds) to reduce false detections.
- Stop all movement when hands leave the camera/tracking field.
- Use the same gesture logic in VR and desktop modes.
- Normalize pinch thresholds according to hand size.
- Support tracking both hands.


## 4. 1:70 Scale and First-Person Perspective

The system should provide an experience of exploring a 1:70 architectural model from a person's perspective.

Explicitly define the scale calculation:
- Scale ratio: `1 / 70`
- Reference human height: 1.70 meters
- Reference eye height: 1.60 meters
- Scaled eye height: `1.60 / 70 ≈ 0.02286` scene units (assuming 1 unit = 1 meter)

However, in WebXR, Quest 3's physical head movement is measured in real-world meters. Scaling the scene down and scaling the camera down are not the same thing.

**Important implementation rule:** Do not directly multiply the camera or XR head-pose data by 1/70, as this would distort the user's real head tracking. Instead, create a single, consistent transformation system.

Separate the scene units, the original model scale, the user's virtual eye height, and XR tracking transforms from each other.

Implement mathematically consistent first-person navigation within a 1:70 model. Explain the method used in README.

Do not force the user's camera height to a fixed artificial value; preserve Quest 3's real head movements.


## 5. Sample 3D Environment

Create a simple architectural test scene containing:
- Ground/floor
- Grid
- Walls
- Doors
- Box objects at different heights
- Scale references
- Direction markers for testing walking and rotation

Build a modular structure that can later load architectural models in `.glb` or `.gltf` formats.


## 6. Desktop Mode

On desktop browsers:
- Request webcam access.
- Use MediaPipe Hand Landmarker.
- Show hand landmark points over the video image.
- Detect pinch gestures in real time.
- Apply forward movement and left/right rotation to the 3D scene.
- Display an error if camera access is denied.
- Request explicit permission before starting the webcam.
- Include a debug panel showing the active gesture and tracking status.

In Quest 3 VR mode, use native WebXR hand tracking instead of the webcam.


## 7. Interface

Create a minimal, modern interface.

Buttons:
- Enter VR
- Start Camera
- Stop Camera
- Reset Position

Debug panel:
- XR session status
- Hand tracking status
- Detected active hand
- Active pinch gesture
- Forward movement speed
- Rotation speed
- Selected scale ratio
- FPS

In VR, add a simple 3D status indicator that helps confirm movement is working without obstructing the view.


## 8. Performance

For smooth performance on Meta Quest 3:
- Avoid unnecessary geometry and draw calls.
- Update hand tracking data on every XR frame.
- Use frame-rate-independent movement.
- Manage desktop and VR rendering through Three.js `renderer.setAnimationLoop()`.
- Prevent desktop camera processing from conflicting with an active XR session.
- Implement resource cleanup and session lifecycle management.


## 9. GitHub Pages Compatibility

Deliver the project in the following structure:


```text
webxr-quest3/
├── index.html
├── css/
│   └── style.css
├── js/
│   ├── main.js
│   ├── xr-manager.js
│   ├── hand-tracking.js
│   ├── gestures.js
│   ├── locomotion.js
│   └── desktop-hands.js
├── assets/
│   └── models/
└── README.md
```

Provide complete, runnable code for every file.

Configure CDN import maps correctly. Write ES Module links so they also work when GitHub Pages serves the project from a subdirectory.


## 10. Testing and Acceptance Criteria

The project should satisfy these conditions:
1. The GitHub Pages URL opens on desktop.
2. Hand tracking starts with Start Camera.
3. Pinch gestures on desktop enable forward and left/right movement.
4. The same URL opens in Quest 3 Browser.
5. Enter VR starts an immersive-vr session.
6. Native Quest 3 hand tracking is used.
7. Thumb + index finger pinch moves forward.
8. Thumb + pinky pinch turns right.
9. Thumb + ring finger pinch turns left.
10. Releasing a pinch stops movement.
11. Head rotation produces natural viewing direction.
12. The 1:70 scale logic is correct.
13. Ending the VR session does not cause errors.
14. No critical JavaScript errors appear in the console.

## 11. Deliverables

Do not provide only theoretical explanations or pseudocode.

**Produce a working WebXR project.**
- Provide the complete source code for every file.
- Do not leave missing functions or TODO placeholders.
- Implement the gesture-detection mathematics.
- Use actual WebXR joint-position data for Quest 3.
- Use actual MediaPipe landmark data for desktop.
- Connect both tracking systems to a shared gesture engine.
- Explain GitHub Pages deployment and Quest 3 testing in README.
- If possible, include automated tests for gesture detection.

Do not claim any features have been tested on a real Quest 3 if they have not been.

**Final goal:** A WebXR VR experience hosted on GitHub Pages, started on Quest 3 with Enter VR, and navigable through hand gestures alone (without controllers), supporting architectural scale 1:70.
