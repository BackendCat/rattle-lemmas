import { Bead } from "@/shared/ui/brand/bead-line"
import type { BeadItem } from "@/shared/ui/brand/bead-line"

export interface LemmaPicture {
  id: string
  name: string
  // The sign between the two lines.
  relation: string
  title: string
  about: string
  before: BeadItem[]
  after: BeadItem[]
}

const { PICKED, PLAIN, MARKED, GONE, NONE } = Bead

function beads(tone: Bead, labels: string): BeadItem[] {
  return [...labels].map((label) => ({ tone, label }))
}

// The lemmas people re-prove most, as far as they can be drawn.
export const PICTURES: LemmaPicture[] = [
  {
    id: "Rattle.core.crate.proofs.Numbers.Elementary.Proofs.Lanes.Lists.is_found",
    name: "is_found",
    relation: "\u2261",
    title: "The element is there, so you get it",
    about:
      "When index i holds an element, get_or returns it. The default is never used.",
    before: [
      ...beads(PLAIN, "abc"),
      ...beads(MARKED, "d"),
      ...beads(PLAIN, "e"),
    ],
    after: [...beads(NONE, "abc"), ...beads(MARKED, "d"), ...beads(NONE, "e")],
  },
  {
    id: "native.List.drop_of_length-le",
    name: "drop_of_length-le",
    relation: "\u2261",
    title: "Drop more than there is",
    about: "Dropping at least the whole length leaves nothing.",
    before: beads(GONE, "abc"),
    after: [{ tone: PLAIN, label: "[ ]" }],
  },
  {
    id: "native.List.take_left",
    name: "take_left",
    relation: "\u2261",
    title: "Take the first list back",
    about:
      "Join two lists, then take the length of the first. You get the first one back.",
    before: [...beads(PICKED, "abc"), ...beads(PLAIN, "de")],
    after: [...beads(PICKED, "abc"), ...beads(NONE, "de")],
  },
  {
    id: "Rattle.core.specs.Lemmas.Traits.Hash.both",
    name: "both",
    relation: "\u22a2",
    title: "Both are true, so each is",
    about: "From a && b you get a, and you get b.",
    before: [
      { tone: PICKED, label: "a" },
      { tone: PLAIN, label: "&&" },
      { tone: PICKED, label: "b" },
    ],
    after: [
      { tone: PICKED, label: "a" },
      { tone: NONE },
      { tone: PICKED, label: "b" },
    ],
  },
]
