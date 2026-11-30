# Figure Eight follow-through — throwaway style prototype

Question: which visual treatment should the reusable tutorial rope use?

Three Blender look-development stills use **the same mesh, rope radius, camera, pose, end marker placement and framing**. Only material, floor and lighting treatment change. The user specifically requested different rope visual styles, so this adapts the prototype skill's UI branch to material studies rather than changing the surrounding app layout.

- A — Alpine braid: orange woven surface, warm neutral studio.
- B — Soft sculpt: matte green, simplified surface, pale sage studio.
- C — Night studio: pale woven rope, dark ground, cool rim light.

Open `index.html` directly. After regenerating images, run `python3 expo/prototypes/figure-eight-style-prototype/make-review.py` from the repository root to refresh the self-contained comparison page. Switch with the bottom arrows, A/B/C buttons, or keyboard arrows. `?variant=A`, `?variant=B` and `?variant=C` select the initial treatment. The visible state explains what changed. No server, package installation, app route or database is involved. This new lesson has no existing app page; the review is kept outside production routing, next to Expo source.

Regenerate the source scenes and images from the repository root:

```sh
/Applications/Blender.app/Contents/MacOS/Blender -b -t 6 --python expo/prototypes/figure-eight-style-prototype/generate.py
```

Renders use Cycles on CPU by default (24 samples with denoising); set `KNOT_RENDER_DEVICE=GPU` to try Metal. The initial Metal render stalled in this session, so these delivered images use CPU rendering. Each `style-*.blend` is editable. `geometry.json` records the shared centerline. The model is one continuous rope with a return loop and a parallel retraced section. The loop is displayed without a harness to isolate rope appearance; this is **not a finished tying-in tutorial**, an animated tying sequence or a verified instructional knot. It requires topology, dressing, harness attachment and motion review before lesson use.

Reference consulted for knot structure: [Animated Knots, Figure Eight follow-through](https://www.animatedknots.com/figure-8-follow-through-loop-knot). Reference images were inspected temporarily and are not included in this artifact. Geometry and renders are original.

Verdict: the user selected **A — Alpine braid**. Carry forward the orange woven rope, dark working-end marker and warm studio lighting. This approves the visual direction only; knot geometry, harness attachment and the tying animation still need validation. Preserve B and C as discarded alternatives on the capture branch. No production app code is changed.

Capture branch: `prototype/figure-eight-visual-styles`. Related implementation issue: [#325](https://github.com/Dosbodoke/chooselife/issues/325).
