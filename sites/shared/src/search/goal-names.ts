// Identifiers worth trying as definitions: words with a letter that the goal
// does not bind itself, minus the universe keyword and one-letter type
// variables such as A.
const IDENTIFIER = /[\p{L}_][\p{L}\p{N}_'.?-]*/gu
const BINDER = /[({\u2983]([^(){}\u2983\u2984:]+):/gu
const TYPE_VARIABLE = /^\p{Lu}$/u

export function goalNames(text: string) {
  const bound = new Set(
    [...text.matchAll(BINDER)].flatMap((match) => match[1].trim().split(/\s+/))
  )
  const words = text.match(IDENTIFIER) ?? []
  return [...new Set(words)].filter(
    (word) => word !== "Type" && !bound.has(word) && !TYPE_VARIABLE.test(word)
  )
}
