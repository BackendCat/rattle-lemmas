import { Bead } from "@/shared/ui/brand/bead-line"
import type { BeadItem } from "@/shared/ui/brand/bead-line"

export type LemmaPicture = {
  slug: string
  name: string
  // The sign between the two lines.
  relation: string
  title: string
  about: string
  before: BeadItem[]
  after: BeadItem[]
}

const { AMBER, CREAM, INK, GONE, NONE } = Bead

function beads(tone: Bead, labels: string): BeadItem[] {
  return [...labels].map((label) => ({ tone, label }))
}

export const PICTURES: LemmaPicture[] = [
  {
    slug: "rattle_lemmas.Slice.drop_take_swap",
    name: "drop_take_swap",
    relation: "\u2261",
    title: "Take then drop, or drop then take",
    about:
      "Cut the end off first or the start off first. The same middle is left.",
    before: [
      ...beads(GONE, "12"),
      ...beads(AMBER, "345"),
      ...beads(CREAM, "6"),
    ].map((bead, index) => (index === 5 ? { ...bead, tone: GONE } : bead)),
    after: [...beads(NONE, "12"), ...beads(AMBER, "345"), ...beads(NONE, "6")],
  },
  {
    slug: "native.List.take-append-drop",
    name: "take-append-drop",
    relation: "\u2261",
    title: "Cut a list and join it back",
    about:
      "The first i elements followed by the rest are the whole list again.",
    before: [...beads(AMBER, "12"), ...beads(CREAM, "3456")],
    after: beads(AMBER, "123456"),
  },
  {
    slug: "native.List.length-reverse",
    name: "length-reverse",
    relation: "5 = 5",
    title: "Reversing keeps the length",
    about: "Turn a list around and it still has as many elements.",
    before: [...beads(AMBER, "1"), ...beads(CREAM, "234"), ...beads(INK, "5")],
    after: [...beads(INK, "5"), ...beads(CREAM, "432"), ...beads(AMBER, "1")],
  },
  {
    slug: "tactic.and-right",
    name: "and-right",
    relation: "\u22a2",
    title: "Both are true, so one is",
    about: "From a && b you get b. The tactic grind proves it in one word.",
    before: [
      { tone: AMBER, label: "a" },
      { tone: CREAM, label: "&&" },
      { tone: AMBER, label: "b" },
    ],
    after: [{ tone: NONE }, { tone: NONE }, { tone: AMBER, label: "b" }],
  },
]
