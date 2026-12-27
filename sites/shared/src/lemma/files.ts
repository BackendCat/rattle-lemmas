import { isTacticId } from "../package.ts"
import type { Lemma, SearchResult } from "./types.ts"

export const CHECK_COMMAND = "antt check src"
export const PROJECT_FILE = "antt-project.json"
export const LEMMA_FILE = "src/Lib.antt"

// The complete files `show` prints, in its order. Each is an alternative.
export function filesOf(lemma: Lemma) {
  const { evidence, examples, importFile } = lemma
  const files = evidence?.application ? [evidence.application] : [...examples]
  const imports = importsOf(lemma)
  if (importFile) files.unshift(importFile)
  else if (!files.length && imports.length) files.push(imports.join("\n"))
  return files
}

export function importsOf({ instead, imports }: Lemma | SearchResult) {
  // A tactic's imports alone supply only its dependencies.
  if (instead && isTacticId(instead.id)) return []
  return instead?.imports ?? imports
}

// The one thing to take away: a complete example, or the import line.
export function pasteOf(result: Lemma | SearchResult) {
  const [example] = result.examples
  const complete = result.evidence?.application ?? example
  if (complete) return { text: complete, isExample: true }
  const imports = importsOf(result)
  return imports.length
    ? { text: imports.join("\n"), isExample: false }
    : undefined
}
