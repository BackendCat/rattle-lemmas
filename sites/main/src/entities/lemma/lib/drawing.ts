import { Bead } from "@/shared/ui/brand/bead-line"
import type { BeadItem } from "@/shared/ui/brand/bead-line"

import { DRAWINGS } from "../config/drawings"

export interface LemmaDrawing {
  before: BeadItem[]
  // The sign between the two sides.
  relation: string
  after: BeadItem[]
  // The drawn side with the example written in, such as `take 2 abcde`.
  example: string
}

const TONE: Partial<Record<string, Bead>> = {
  "+": Bead.PICKED,
  "-": Bead.GONE,
  "*": Bead.NEW,
}

export function drawingOf(id: string): LemmaDrawing | undefined {
  const line = DRAWINGS[id]
  if (!line) return undefined
  // Logic draws `||` itself, so the columns are read from the end.
  const parts = /^(.*)\|(.+)\|([^|]+)\|([^|]*)$/u.exec(line)
  if (!parts) return undefined
  const [, before, after, relation, example] = parts
  return { before: beads(before), relation, after: beads(after), example }
}

function beads(text: string): BeadItem[] {
  return text.split(",").map((item) => {
    const tone = TONE[item[0]]
    return tone
      ? { tone, label: item.slice(1) }
      : { tone: Bead.PLAIN, label: item }
  })
}
