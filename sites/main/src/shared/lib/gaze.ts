// How sharply the head follows; past this it is turned all the way.
const EAGERNESS = 1.6

// Where a snake that points left looks, from the way between its neck and what
// it looks at. All results run from -1 to 1. Something right behind it is
// nowhere to turn to, so the head comes back to the middle instead of jumping
// from one side to the other.
export function gaze(neckMinusX: number, neckMinusY: number) {
  const distance = Math.hypot(neckMinusX, neckMinusY) || 1
  const eyeX = -neckMinusX / distance
  const eyeY = -neckMinusY / distance
  const turn = Math.max(-1, Math.min(1, -eyeY * EAGERNESS))
  return { turn, eyeX, eyeY }
}
