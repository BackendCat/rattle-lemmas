const TOKEN = /[(){}\u2983\u2984]|[^\s(){}\u2983\u2984]+/gu
const DEPTH: Record<string, number> = {
  "(": 1,
  "{": 1,
  "\u2983": 1,
  ")": -1,
  "}": -1,
  "\u2984": -1,
}
const RELATIONS = new Set([
  "\u2261",
  "\u2262",
  "\u2264",
  "\u2265",
  "<",
  ">",
  "\u2194",
  "\u2243",
])

// Two sides of an equality are compared with each other, so a line breaks
// before the outer relation first. The parts join with one space.
export function breakAtRelation(text: string) {
  let depth = 0
  for (const { 0: token, index } of text.matchAll(TOKEN)) {
    depth += DEPTH[token] ?? 0
    if (depth === 0 && index > 0 && RELATIONS.has(token))
      return [text.slice(0, index).trimEnd(), text.slice(index)]
  }
  return [text]
}
