const COMMON = new Set(["true", "false", "some", "none", "suc", "zero"])
// Functions have plain lower-case names; types, operators and literals do not.
const WORD = /^[a-z_][\w?'-]*$/
const SHOWN = 3

// The functions a statement is about, by their short names.
export function definitionTags(uses: string[]) {
  const short = uses.map((name) => name.slice(name.lastIndexOf(".") + 1))
  return [...new Set(short)]
    .filter((name) => WORD.test(name) && !COMMON.has(name))
    .slice(0, SHOWN)
}
