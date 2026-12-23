const DURATION_MS = 1150
const FRAMES = 36
const POINTS = 140
// The snake that carries the new theme across the page, in pixels.
const BODY = 64
const SWAY = 20
const WAVELENGTH = 260
const WAVES_PER_RUN = 3
const BEYOND = 200
const STILL = "(prefers-reduced-motion: reduce)"

// Changes the page behind a snake that crawls out of the top right corner. The
// new page shows inside the curve, the old one outside; the strip between them
// is the body, painted in styles.css as the background of the transition.
export function wipe(change: () => void) {
  const supported = "startViewTransition" in document
  if (!supported || window.matchMedia(STILL).matches) {
    change()
    return
  }
  const root = document.documentElement
  root.dataset.wiping = ""
  const transition = document.startViewTransition(change)
  void transition.ready.then(
    () => {
      crawl("::view-transition-new(root)", (reach, phase) =>
        inside(curve(reach - BODY, phase))
      )
      crawl("::view-transition-old(root)", (reach, phase) =>
        outside(curve(reach, phase))
      )
    },
    // The browser skipped the show; the page has changed all the same.
    () => undefined
  )
  void transition.finished.finally(() => delete root.dataset.wiping)
}

type Point = [x: number, y: number]

function crawl(
  pseudoElement: string,
  shape: (reach: number, phase: number) => string
) {
  const { innerWidth, innerHeight } = window
  const farthest = Math.hypot(innerWidth, innerHeight) + BODY + SWAY
  const clipPath = Array.from({ length: FRAMES + 1 }, (_, frame) => {
    const time = frame / FRAMES
    const reach = farthest * time ** 1.35
    return shape(reach, time * WAVES_PER_RUN * 2 * Math.PI)
  })
  document.documentElement.animate(
    { clipPath },
    { duration: DURATION_MS, easing: "linear", fill: "both", pseudoElement }
  )
}

// A quarter circle around the corner that sways like a crawling snake.
function curve(reach: number, phase: number): Point[] {
  const radius = Math.max(0, reach)
  const sway = Math.min(SWAY, radius / 6)
  return Array.from({ length: POINTS + 1 }, (_, index) => {
    const angle = (index / POINTS) * (Math.PI / 2 + 0.2) - 0.1
    const along = (angle * Math.max(radius, WAVELENGTH)) / WAVELENGTH
    const distance = radius + sway * Math.sin(along * 2 * Math.PI - phase)
    return [
      window.innerWidth - distance * Math.cos(angle),
      distance * Math.sin(angle),
    ]
  })
}

function inside(edge: Point[]) {
  const right = window.innerWidth + BEYOND
  return `polygon(${list([[right, -BEYOND], ...edge])})`
}

// The whole page with the inside cut out of it.
function outside(edge: Point[]) {
  const right = window.innerWidth + BEYOND
  const bottom = window.innerHeight + BEYOND
  const start: Point = [right, -BEYOND]
  const page: Point[] = [
    start,
    [right, bottom],
    [-BEYOND, bottom],
    [-BEYOND, -BEYOND],
    start,
  ]
  return `polygon(evenodd, ${list([...page, ...edge, start])})`
}

function list(points: Point[]) {
  return points
    .map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`)
    .join(", ")
}
