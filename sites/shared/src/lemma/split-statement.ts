export interface ContextEntry {
  text: string
  binder: boolean
}
export interface Sequent {
  context: ContextEntry[]
  conclusion: string
}

const OPENING = new Set(["(", "{", "\u2983"])
const CLOSING = new Set([")", "}", "\u2984"])
// Brackets are tokens of their own; everything else ends at a space.
const TOKEN = /[(){}\u2983\u2984]|[^\s(){}\u2983\u2984]+/gu
const ARROWS = new Set(["\u2192", "->"])
const QUANTIFIERS = new Set(["\u2200", "forall"])
// The body of a lambda runs to the end, so arrows after it are its own. A
// longer word such as λ' is a name.
const LAMBDA = /^(?:\u03bb$|\\)/u

// A statement is a function type: whatever stands before its last outer arrow
// is given, the rest is concluded. Returns undefined, and the text is shown
// whole, when the brackets do not balance, a quantifier sits inside an operand,
// or an outer let has an arrow after it, which may be a further premise.
export function splitStatement(text: string): Sequent | undefined {
  const parts: string[] = []
  let depth = 0
  let start = 0
  let insideLet = false
  for (const match of text.matchAll(TOKEN)) {
    const [token] = match
    if (OPENING.has(token)) depth += 1
    if (CLOSING.has(token)) depth -= 1
    if (depth < 0) return undefined
    if (depth > 0) continue
    if (LAMBDA.test(token)) {
      depth = unclosed(text.slice(match.index))
      break
    }
    if (token === "let") insideLet = true
    if (QUANTIFIERS.has(token) && text.slice(start, match.index).trim())
      return undefined
    if (!ARROWS.has(token)) continue
    if (insideLet) return undefined
    parts.push(text.slice(start, match.index).trim())
    start = match.index + token.length
  }
  const conclusion = text.slice(start).trim()
  if (depth !== 0 || !conclusion || parts.includes("")) return undefined
  return {
    context: parts.flatMap((part): ContextEntry[] => {
      const binder = isBinder(part)
      const groups = binder ? bracketGroups(part) : [part]
      return groups.map((group) => ({ text: group, binder }))
    }),
    conclusion,
  }
}

function unclosed(text: string) {
  return [...text.matchAll(TOKEN)].reduce(
    (depth, [token]) =>
      depth + Number(OPENING.has(token)) - Number(CLOSING.has(token)),
    0
  )
}

// `(a b : Bool)`, `{A : Type 0}` and `∀ xs` introduce names; any other entry
// is a premise.
function isBinder(part: string) {
  if (QUANTIFIERS.has(part.split(/[\s({\u2983]/u)[0])) return true
  let depth = 0
  for (const [token] of part.matchAll(TOKEN)) {
    if (depth === 0 && !OPENING.has(token)) return false
    if (OPENING.has(token)) depth += 1
    if (CLOSING.has(token)) depth -= 1
  }
  return part.includes(":") || !part.startsWith("(")
}

// `{A : Type 0} (x y : A)` is two groups; `∀ {xs}` stays one.
function bracketGroups(part: string) {
  const groups: string[] = []
  let depth = 0
  let start = 0
  for (const { 0: token, index } of part.matchAll(TOKEN)) {
    if (depth === 0 && !OPENING.has(token)) return [part]
    if (OPENING.has(token)) depth += 1
    if (CLOSING.has(token)) depth -= 1
    if (depth > 0) continue
    groups.push(part.slice(start, index + token.length).trim())
    start = index + token.length
  }
  return groups
}
