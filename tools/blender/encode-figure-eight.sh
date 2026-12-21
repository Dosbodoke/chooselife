#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
python3 - <<'CHECK'
from pathlib import Path
frames=Path('release-artifacts/figure-eight/frames')
missing=[i for i in range(1,361) if not (frames/f'frame-{i:04d}.png').is_file()]
if missing: raise SystemExit(f'Render is incomplete: {len(missing)} missing frames, beginning at {missing[0]}')
CHECK
ffmpeg -y -framerate 12 -i release-artifacts/figure-eight/frames/frame-%04d.png \
  -c:v libx264 -preset slow -crf 18 -g 12 -keyint_min 12 -sc_threshold 0 -pix_fmt yuv420p -movflags +faststart -an \
  expo/assets/knots/figure-eight/lesson.mp4
ffprobe -v error -select_streams v:0 -show_entries stream=codec_name,pix_fmt,width,height,nb_frames,duration \
  -of json expo/assets/knots/figure-eight/lesson.mp4
