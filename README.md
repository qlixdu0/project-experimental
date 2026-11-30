# WebXR Quest 3 – Hand Tracking VR Locomotion System (1:70 Scale)

A static, zero-build WebXR application built with Three.js, native WebXR Hand Tracking (for Meta Quest 3), and MediaPipe Hand Landmarker (for desktop webcam testing). It allows human-scale first-person navigation inside a **1:70 architectural model**.

## Architecture & File Structure

```text
webxr-quest3/
├── index.html             # Entry point with pinned CDN import map
├── css/
│   └── style.css          # Glassmorphic HUD & webcam overlay styling
├── js/
│   ├── main.js            # Scene setup, 1:70 environment, GLTF loader & loop
│   ├── xr-manager.js      # WebXR session & reference space lifecycle
│   ├── hand-tracking.js   # Quest 3 native XRHand 25-joint mapper
│   ├── desktop-hands.js   # Desktop webcam & MediaPipe Hand Landmarker
│   ├── gestures.js        # Shared normalized hysteresis gesture engine
│   └── locomotion.js      # 1:70 scale math & frame-independent movement
├── tests/
│   └── gestures.test.mjs  # Automated unit tests for gesture recognition
└── assets/
    └── models/            # Place custom .glb / .gltf 1:70 models here
```

## 1:70 Scale & Perspective Mathematics

- **Scale Ratio:** `1 : 70` (`1 / 70 ≈ 0.0142857`)
- **Reference Human Height:** `1.70 m` (`0.02429` model units)
- **Reference Eye Height:** `1.60 m` (`1.60 / 70 ≈ 0.02286` model units)

### Why Camera / Head Pose Is Never Scaled by `1/70`
In WebXR, Meta Quest 3 measures physical head translation and stereo interpupillary distance (`IPD ≈ 0.063 m`) in real-world `1:1` meters. Multiplying the camera or XR head pose by `1/70` would corrupt stereo depth perception and cause a `1 m` physical step to translate `70 m` through the virtual building.

Instead, this project decouples **XR Tracking Space** from **Architectural Model Space**:
1. **`XRPlayerRig` (`1:1` meters):** Holds the WebXR camera and hand joint meshes. Quest 3's `local-floor` reference space maps the user's real physical eye height directly into the rig without artificial clamping.
2. **`ArchitecturalModel_1_to_70` (`70x` world transform):** Architectural assets are authored in `1:70` scale units (`0.02286` units = `1.60 m` eye height) inside a root container scaled by `70`.
3. **Desktop Alignment:** When running outside VR on a desktop browser, `LocomotionController.setXRMode(false)` places the camera at `y = 1.60 m` inside the rig—matching `0.02286` units inside the `1:70` model.

## Hand Gesture Controls

| Gesture | Action | Notes |
| :--- | :--- | :--- |
| **Thumb + Index Pinch** | Walk Forward | Moves horizontally along head gaze direction (ignores pitch) |
| **Thumb + Pinky Pinch** | Rotate Right | Smooth yaw rotation around world Y-axis |
| **Thumb + Ring Pinch** | Rotate Left | Smooth yaw rotation around world Y-axis |
| **Open Hand / No Tracking** | Stop | Immediate zero-velocity stop |

## GitHub Pages Deployment

1. Push the `webxr-quest3/` directory contents to a GitHub repository.
2. Open **Settings → Pages** in your repository.
3. Under **Build and deployment**, select **Deploy from a branch** (`main` / `/root`).
4. Wait for GitHub Pages to publish the HTTPS URL (WebXR and `getUserMedia` strictly require HTTPS).

## Testing Instructions

### 1. Automated Gesture Unit Tests (Local)
```bash
node --test tests/gestures.test.mjs
```

### 2. Desktop Browser Testing
1. Open the GitHub Pages HTTPS URL in Chrome or Edge.
2. Click **Start Camera** and grant webcam permission.
3. Hold your hand in view; verify green fingertip landmarks appear on the video overlay and test walking/turning via pinches.

### 3. Meta Quest 3 Testing (Target Device Verification Checklist)
*Note: Verify the following steps directly on a physical Meta Quest 3 headset running Quest Browser:*
1. Ensure **Hand and Body Tracking** is enabled in Quest Settings (`Settings → Movement Tracking`).
2. Open the GitHub Pages HTTPS URL in the **Meta Quest Browser**.
3. Put down the Touch Plus controllers so hand tracking activates, then tap **Enter VR** using hand pinch/poke.
4. Confirm the `immersive-vr` session starts, blue/green joint spheres track your fingers, and pinching Thumb+Index / Thumb+Pinky / Thumb+Ring moves and rotates you smoothly at human eye height inside the 1:70 architectural space.
