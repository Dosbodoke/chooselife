# Figure Eight: first authoring experiment

Research date: 2026-11-30. Recommendation, not an implemented or visually approved asset.

## Decision

Use Blender to author a reusable rope asset and studio scene. Give each knot its own verified motion. The user's latest request makes Figure Eight the first lesson, superseding the overhand-first order in [issue #325](https://github.com/Dosbodoke/chooselife/issues/325). The user selected **Figure Eight follow-through for tying in**. The initial single Figure Eight is a stage of that lesson; completion requires the attachment and full retracing sequence.

The detailed tooling research lives in `plans/knot-authoring.research.md`.

## Local evidence

- Read the supplied Astra handoff and issue #325. The issue requires offline interactive playback, scrubbing, speed controls and rotation; a rendered video alone cannot satisfy it.
- Inspected `~/Downloads/ChooseLife-knot-study.HwyymQ/overhand-knot.html` as source, not in a browser. It builds a 272-section, 14-sided tube with a simple directional-light shader and sinusoidal color detail. The tying motion samples an advancing interval along a predefined path; tightening scales and offsets the anchors. Those observations explain concrete limits to improve, but are not a fresh visual review.
- `/Applications/Blender.app/Contents/MacOS/Blender --version` reports Blender 5.2.2 LTS.
- `sysctl -n machdep.cpu.brand_string` reports Apple M5 Pro.
- A factory-startup background Python probe successfully imported `bpy`, found Curve to Mesh and Principled BSDF node types, and enumerated `Apple M5 Pro (GPU - 16 cores)` as a Metal device. This verifies availability, not rendering performance. No preferences or existing scene were saved.

## Proposed visual direction

Use a clean braided climbing-rope appearance: a warm orange body, understated lighter tracer yarns, and a clearly contrasting short end marker. Rounded end caps, restrained fiber sheen, shallow braid relief, and broad soft lights should make it feel tangible. Start with an uncluttered neutral background and a nearly orthographic three-quarter view. Keep enough depth separation to read every crossing. These are art-direction recommendations to test, not proven settings.

Keep braid detail attached to material positions along the rope so it does not slide or rescale during deformation. Use surface normal/bump detail for most of the weave; reserve individual fiber geometry for close-up render experiments. Blender's [Principled BSDF](https://docs.blender.org/manual/en/latest/render/shader_nodes/shader/principled.html) supplies roughness and a sheen layer that simulates tiny surface fibers.

Reuse the rope generator, material, end marker, lights, camera conventions and render settings. Author the rope path, passing order, poses and timing per knot. A nice static knot model does not supply the tying motion.

## First test

1. Make one still of a loose Figure Eight and one close-up of a crossing to judge material, lighting and silhouette before a complete animation.
2. Block the complete follow-through sequence: establish the rope and working end; form a loose Figure Eight; pass the working end through the depicted harness’s designated tie-in points; retrace the original knot in reverse with each passage visible; dress and tighten; hold for inspection. Use [Petzl’s tying-in reference](https://www.petzl.com/GB/en/Sport/Knots?ActivityName=Indoor-and-Outdoor-Climbing) and [Animated Knots’ follow-through reference](https://www.animatedknots.com/figure-8-follow-through-loop-knot). Set duration after blocking so every retracing passage has enough time. Choose a specific harness reference and follow its instructions for tie-in points; do not substitute a generic ring in the finished tying-in lesson. Tail length and final inspection guidance must be verified before publication.
3. Allocate the longest readable action to retracing the initial eight. Keep the paired strands distinguishable without implying that they are separate ropes. Keep the camera stationary during it and pause before and after the crossing. Show a separate alternate angle for checking.
4. Author intermediate poses around the crossing. Interpolation between correct endpoint poses does not ensure a collision-free motion. Track length, radius, nonadjacent segment clearance and the identity of the marked end across the full sequence.
5. Deliver editable `.blend` source, reproducible generation script, a review video, and an account of generated versus manually corrected poses. Check normal speed, half speed and a mobile-sized presentation. Match the final configuration against a physical tie.
6. Test one short animated export in the intended runtime before producing the whole catalog. Then try a two-rope knot with the same visual setup to test reuse.

## Interactive delivery constraint

Blender's [glTF manual](https://docs.blender.org/manual/en/latest/addons/scene_gltf2.html) says curves must become meshes and supports object/bone transforms and shape-key animation. A procedural curve or modifier setup is not itself a portable animation rig. For the mobile version, either bake a fixed-topology mesh animation into supported morph targets/skin animation, or export sampled rope paths and reconstruct the surface at runtime. Choose between these after checking size, deformation quality and playback on the actual devices. Keep a simpler texture-based material for interactive playback; validate its appearance separately from Cycles.

## Acceptance

The rope reads as braided fabric at the intended size, the marked end remains identifiable, the threading is unambiguous, no strand visibly intersects another during motion, no obvious rope growth or texture sliding occurs, and the result is readable from a second angle. Have an experienced rigger verify highline-specific instruction before publication, as required by issue #325. No candidate model or animation was created during this research.

## Selected visual direction

The user selected **A — Alpine braid** from the three Blender studies: orange woven rope, dark working-end marker and warm studio lighting. The alternatives are preserved on `prototype/figure-eight-visual-styles`. This is approval of appearance, not instructional geometry or animation. Use A for the Figure Eight follow-through development.
