import { Topic } from "@site/shared/lemma"

type TopicVisual = {
  label: string
  // Written in the language of the lemmas themselves.
  glyph: string
  about: string
  // Literal class names so Tailwind can see them.
  tile: string
}

export const TOPIC_COPY: Record<Topic, TopicVisual> = {
  [Topic.LISTS]: {
    label: "Lists",
    glyph: "[ ]",
    about: "take, drop, append, lookup",
    tile: "bg-topic-lists/20 text-topic-lists",
  },
  [Topic.NUMBERS]: {
    label: "Numbers",
    glyph: "\u2115",
    about: "naturals, integers, rationals",
    tile: "bg-topic-numbers/20 text-topic-numbers",
  },
  [Topic.LOGIC]: {
    label: "Booleans and logic",
    glyph: "\u2227",
    about: "and, or, not, decisions",
    tile: "bg-topic-logic/20 text-topic-logic",
  },
  [Topic.BITS]: {
    label: "Bits and bytes",
    glyph: "01",
    about: "masks, shifts, endianness",
    tile: "bg-topic-bits/20 text-topic-bits",
  },
  [Topic.ALGEBRA]: {
    label: "Order and algebra",
    glyph: "\u2264",
    about: "rings, fields, lattices",
    tile: "bg-topic-algebra/20 text-topic-algebra",
  },
  [Topic.REALS]: {
    label: "Real numbers",
    glyph: "\u211d",
    about: "limits, continuity, analysis",
    tile: "bg-topic-reals/20 text-topic-reals",
  },
  [Topic.TEXT]: {
    label: "Text",
    glyph: "Aa",
    about: "strings, positions, search",
    tile: "bg-topic-text/20 text-topic-text",
  },
  [Topic.TYPES]: {
    label: "Types and equality",
    glyph: "\u2261",
    about: "paths, options, quotients",
    tile: "bg-topic-types/20 text-topic-types",
  },
  [Topic.RATTLE]: {
    label: "Rattle's own proofs",
    glyph: "\u22a2",
    about: "core, alloc, heap, std",
    tile: "bg-topic-rattle/20 text-topic-rattle",
  },
  [Topic.OTHER]: {
    label: "Everything else",
    glyph: "\u2026",
    about: "examples and mixed goals",
    tile: "bg-topic-other/20 text-topic-other",
  },
}
