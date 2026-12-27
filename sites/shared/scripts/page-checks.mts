import { filesOf, importsOf } from "../src/lemma/files.ts"
import { LemmaKind } from "../src/lemma/types.ts"
import type { Lemma } from "../src/lemma/types.ts"

export function copiesMatch(
  lemma: Lemma,
  printed: string,
  rows: [string, string][]
) {
  const expected = new Map<string, string>()
  const imports = importsOf(lemma)
  if (lemma.kind === LemmaKind.TACTIC)
    expected.set("complete example", lemma.examples[0])
  else if (imports.length) expected.set("import line", imports.join("\n"))

  const files = filesOf(lemma)
  if (lemma.steps.length && files.length) {
    expected.set("setup commands", lemma.steps.join("\n"))
    expected.set("project settings", JSON.stringify(lemma.project, null, 2))
    files.forEach((text, index) => {
      const number = files.length > 1 ? " " + (index + 1) : ""
      expected.set("complete file" + number, text)
    })
  }
  for (const [label, text] of rows) {
    if (!text || !printed.includes(text) || expected.get(label) !== text)
      return false
    expected.delete(label)
  }
  return expected.size === 0
}

export function allProjects(repos: string[], links: string[]) {
  const expected = new Set(repos.map((repo) => "/projects/" + repo + "/"))
  return (
    expected.size > 0 &&
    links.every((link) => expected.delete(link)) &&
    !expected.size
  )
}
