# Figure Eight follow-through authoring

The selected style is **A — Alpine braid**. This generator creates an editable Blender animation, the Expo poster, chapter manifest and a PNG frame sequence. It uses one continuous, constant-length rope, with a fixed material coordinate system and a contrasting working end. The standing part feeds from outside the frame. The trajectory is choreographed, not a physical rope simulation.

## Reproduce

From the repository root, with Blender and FFmpeg installed:

```sh
/Applications/Blender.app/Contents/MacOS/Blender -b -t 8 --python tools/blender/figure-eight.py
ffmpeg -y -framerate 12 -i release-artifacts/figure-eight/frames/frame-%04d.png -c:v libx264 -preset slow -crf 18 -g 12 -keyint_min 12 -sc_threshold 0 -pix_fmt yuv420p -movflags +faststart -an expo/assets/knots/figure-eight/lesson.mp4
```

Default render: Cycles CPU, 960 × 600, 12 fps, 360 frames / 30 seconds, 8 samples plus denoising. CPU is intentional: the initial Metal attempt stalled on this machine. Set `KNOT_RENDER_DEVICE=GPU` to try Metal on another setup. No cloud service or external media is needed.

Outputs:

- `release-artifacts/figure-eight/figure-eight-follow-through.blend`: editable mesh pose keys, materials, lights, schematic attachment eyes, timeline markers and camera.
- `release-artifacts/figure-eight/frames/`: individual review frames.
- `expo/assets/knots/figure-eight/lesson.mp4`: bundled H.264 video.
- `expo/assets/knots/figure-eight/poster.png`: full-pose cover.
- `expo/assets/knots/figure-eight/manifest.json`: timings and measured geometric spacing.

The .blend opens at frame 1. Scrub frames 1–360. Frame 360 is the completed loose retrace. Retain the generator as the reproducible source; changing knots requires authored paths and timing, while materials and the studio setup can carry over.

## Expo use

`expo/features/knots/figure-eight.tsx` plays the bundled video with `expo-video` through `use-lesson-player.ts`, which reads chapter timings from `manifest.json`. `/knots/figure-eight` opens a full-screen, story-style lesson with one progress segment per chapter. Tap the right side to play or advance, the left side to replay or go back, and hold to pause. A development-only Home quick action links to it. Playback pauses at each chapter end, when the screen loses focus and when the app backgrounds. There is no automatic playback or network media dependency. EN/PT text and a retry state are included.

Install dependencies with `pnpm install`. Since `expo-video` is a new native module, rebuild an existing development client (`pnpm --dir expo ios`) before opening it. An OTA update alone cannot add that native module. `expo-video` is pinned to 58.0.12 and built from source on iOS (`expo.autolinking.ios.buildFromSource`), because its precompiled framework references `ExpoModulesCore` symbols missing from the core this project ships. No background playback or picture-in-picture entitlement is requested.

## Scope and review status

This is a **rendered review animation**, not a completed safety-validated lesson. It demonstrates forming the initial eight, passing two schematic attachment points and retracing the path. The final knot is deliberately loose so paired strands remain visible. Final dressing, tightening and a partner check are not animated. The attachment eyes are a schematic, not a specific harness model. Confirm the intended harness instructions and obtain instructor review before publishing the instructional lesson.

The generated report measures nonlocal centerline spacing against the chosen rope diameter. That is a geometry sanity check, not proof of knot correctness or a substitute for reviewing motion and a physical tie. The final render and intermediate frames must be inspected. Camera rotation is not available in the video player; retain Blender source for later interactive 3D export.

References consulted for structure: [Petzl knots](https://www.petzl.com/GB/en/Sport/Knots?ActivityName=Indoor-and-Outdoor-Climbing), [Animated Knots Figure Eight follow-through](https://www.animatedknots.com/figure-8-follow-through-loop-knot). Geometry and renders are original; reference images are not bundled.
