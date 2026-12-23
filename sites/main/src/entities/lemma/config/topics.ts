import { Topic } from "@site/shared/lemma"

interface TopicCopy {
  label: string
  about: string
}

export const TOPIC_COPY: Record<Topic, TopicCopy> = {
  [Topic.LISTS]: {
    label: "Lists",
    about: "take, drop, append, lookup",
  },
  [Topic.NUMBERS]: {
    label: "Numbers",
    about: "naturals, integers, rationals",
  },
  [Topic.LOGIC]: {
    label: "Booleans and logic",
    about: "and, or, not, decisions",
  },
  [Topic.BITS]: {
    label: "Bits and bytes",
    about: "masks, shifts, endianness",
  },
  [Topic.ALGEBRA]: {
    label: "Order and algebra",
    about: "rings, fields, lattices",
  },
  [Topic.REALS]: {
    label: "Real numbers",
    about: "limits, continuity, analysis",
  },
  [Topic.TEXT]: {
    label: "Text",
    about: "strings, positions, search",
  },
  [Topic.TYPES]: {
    label: "Types and equality",
    about: "paths, options, quotients",
  },
  [Topic.RATTLE]: {
    label: "Rattle's own proofs",
    about: "core, alloc, heap, std",
  },
  [Topic.OTHER]: {
    label: "Everything else",
    about: "examples and mixed goals",
  },
}
