import { CLASSIC_BASE, MAIN_BASE } from "@site/shared/config"

interface Design {
  // Names the pictures in public/designs.
  key: string
  title: string
  about: string
  live?: { href: string; label: string }
}

export const DESIGNS: Design[] = [
  {
    key: "v1",
    title: "First",
    about: "Everything at once, in small boxes and small type.",
  },
  {
    key: "v2",
    title: "Second",
    about: "The search field got a stage, and the answer became steps.",
  },
  {
    key: "v3",
    title: "Third",
    about:
      "The whole page was a turnstile: what is given on the left, what follows on the right.",
  },
  {
    key: "classic",
    title: "Classic",
    about: "The turnstile stayed, and the rest of the page became calmer.",
    live: { href: CLASSIC_BASE, label: "Open classic" },
  },
  {
    key: "v5",
    title: "Green",
    about: "A snake, topics, a catalog with filters and drawn lemmas.",
  },
  {
    key: "main",
    title: "Main",
    about:
      "The snake moved to a blue field, the catalog to the home page, and the lemmas got plain words.",
    live: { href: MAIN_BASE, label: "Open main" },
  },
]
