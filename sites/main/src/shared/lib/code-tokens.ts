export const CodeRole = {
  KEYWORD: "KEYWORD",
  // What is called: a command, a function, a JSON key.
  DEFINITION: "DEFINITION",
  // What shapes the call: a type, a flag, a shell variable.
  TYPE: "TYPE",
  // Literal values.
  CONSTANT: "CONSTANT",
  VARIABLE: "VARIABLE",
  SYMBOL: "SYMBOL",
} as const
export type CodeRole = (typeof CodeRole)[keyof typeof CodeRole]

export interface CodeToken {
  text: string
  role?: CodeRole
}

export const CodeLanguage = { SHELL: "SHELL", JSON: "JSON" } as const
export type CodeLanguage = (typeof CodeLanguage)[keyof typeof CodeLanguage]

const SHELL_TOKEN =
  /(?<space>\s+)|(?<string>"[^"]*"|'[^']*')|(?<variable>\$\w+|\$\{[^}]*\})|(?<opening>\$\(|&&|\|\||[|;(])|(?<symbol>[)<>&])|(?<assignment>[A-Za-z_]\w*=)|(?<word>[^\s"'$|;()<>&]+)|(?<rest>.)/gu
const JSON_TOKEN =
  /(?<space>\s+)|(?<key>"(?:[^"\\]|\\.)*"(?=\s*:))|(?<string>"(?:[^"\\]|\\.)*")|(?<literal>[\w.+-]+)|(?<symbol>.)/gu
const FLAG = /^--?[A-Za-z]/

// Colours for reading, not parsers: the joined texts are always the input.
export const CODE_TOKENS: Record<CodeLanguage, (text: string) => CodeToken[]> =
  {
    [CodeLanguage.SHELL]: shellTokens,
    [CodeLanguage.JSON]: jsonTokens,
  }

function shellTokens(text: string): CodeToken[] {
  // The next word names a command.
  let atCommand = true
  let atValue = false
  return [...text.matchAll(SHELL_TOKEN)].map(({ 0: token, groups = {} }) => {
    const isValue = atValue
    atValue = Boolean(groups.assignment)
    if (groups.space) {
      if (token.includes("\n")) atCommand = true
      return { text: token }
    }
    if (groups.opening) {
      atCommand = true
      return { text: token, role: CodeRole.SYMBOL }
    }
    if (groups.string) return { text: token, role: CodeRole.CONSTANT }
    if (groups.variable) return { text: token, role: CodeRole.TYPE }
    if (groups.assignment) return { text: token, role: CodeRole.TYPE }
    if (groups.word) {
      if (isValue) return { text: token, role: CodeRole.CONSTANT }
      if (FLAG.test(token)) return { text: token, role: CodeRole.TYPE }
      const role = atCommand ? CodeRole.DEFINITION : CodeRole.VARIABLE
      atCommand = false
      return { text: token, role }
    }
    return { text: token, role: CodeRole.SYMBOL }
  })
}

function jsonTokens(text: string): CodeToken[] {
  return [...text.matchAll(JSON_TOKEN)].map(({ 0: token, groups = {} }) => {
    if (groups.space) return { text: token }
    if (groups.key) return { text: token, role: CodeRole.DEFINITION }
    if (groups.string) return { text: token, role: CodeRole.CONSTANT }
    if (groups.literal) return { text: token, role: CodeRole.TYPE }
    return { text: token, role: CodeRole.SYMBOL }
  })
}
