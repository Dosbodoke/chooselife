// The crease passes through (x, height / 2). Its slope follows the corner
// that was grabbed and goes to zero at either end of the turn.
export function peelGeometry(progress: number, grab: number, width: number) {
  'worklet';
  const wave = progress === 1 ? 0 : Math.sin(Math.PI * progress);
  const sign = grab < 0.5 ? -1 : 1;
  const slope = wave ? sign * (0.14 + 0.44 * Math.abs(2 * grab - 1)) * wave : 0;
  return {
    x: width * (1 - progress),
    angle: Math.atan(slope),
    strength: Math.pow(wave, 0.55),
  };
}

// Tap and automatic turns start from rest and slow down as the page lands.
export function peelEase(t: number) {
  'worklet';
  return 1 - (1 - t) ** 3 * (1 + 3 * t);
}
