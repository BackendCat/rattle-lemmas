import { CodeRole } from "@/shared/lib/code-tokens"
import type { CodeToken } from "@/shared/lib/code-tokens"

interface Scope {
  types: Set<string>
  values: Set<string>
}

const TOKEN =
  /"[^"]*"|\s+|[(){}[\],;\u2983\u2984]|[^\s(){}[\],;\u2983\u2984]+/gu
const BINDER = /[({\u2983]\s*([^:(){}\u2983\u2984]+?)\s+:\s+(\S+)/gu
const LAMBDA = /(?:\u03bb|\u2200)\s+([^(){}\u2983\u2984\u2192]+?)\s*\u2192/gu
// `name x y = proof` names its parameters before the sign.
const CLAUSE = /^\S+((?: [^\s=:]+)+) = /gmu
const LETTER = /[\p{L}\p{N}]/u
const KEYWORDS = new Set(
  "from use open let in where unfolding forall \u03bb \u2200".split(" ")
)
const CONSTANTS = new Set(
  "true false some none Some None zero Equal Less Greater \u22a5".split(" ")
)
// A goal is often typed without binders; one or two letters are its variables.
const SHORT_NAME = /^[a-z]{1,2}['\d\u2080-\u2089]*$/u
const NUMBER_SETS = new Set(["\u2115", "\u2124", "\u211a", "\u211d"])

// Colours for reading, not a parser: the joined texts are always the input.
// `context` is the whole statement when `text` is only a part of it.
export function anttTokens(text: string, context = text): CodeToken[] {
  const scope = readScope(context)
  return [...text.matchAll(TOKEN)].map(([token]) =>
    token.trim() ? { text: token, role: roleOf(token, scope) } : { text: token }
  )
}

function readScope(text: string): Scope {
  const scope: Scope = { types: new Set(), values: new Set() }
  for (const [, names, kind] of text.matchAll(BINDER)) {
    const target = kind === "Type" ? scope.types : scope.values
    for (const name of names.split(/\s+/)) target.add(name)
  }
  for (const pattern of [LAMBDA, CLAUSE])
    for (const [, names] of text.matchAll(pattern))
      for (const name of names.trim().split(/\s+/)) scope.values.add(name)
  return scope
}

function roleOf(token: string, scope: Scope): CodeRole {
  if (scope.types.has(token)) return CodeRole.TYPE
  if (scope.values.has(token)) return CodeRole.VARIABLE
  if (KEYWORDS.has(token)) return CodeRole.KEYWORD
  const name = token.slice(token.lastIndexOf(".") + 1)
  if (CONSTANTS.has(name) || /^["\d]/.test(token)) return CodeRole.CONSTANT
  if (!LETTER.test(token)) return CodeRole.SYMBOL
  if (SHORT_NAME.test(token)) return CodeRole.VARIABLE
  if (NUMBER_SETS.has(name) || /^\p{Lu}/u.test(name)) return CodeRole.TYPE
  return CodeRole.DEFINITION
}
