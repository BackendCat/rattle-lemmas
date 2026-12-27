import {
  REPOSITORY_URL,
  SITE_ORIGIN,
  USING_URL,
} from "../src/config/constants.ts"
import { KIND_ORDER } from "../src/lemma/types.ts"
import type { LemmaKind, Manifest } from "../src/lemma/types.ts"

const KIND_USE: Record<LemmaKind, string> = {
  tactic: "A short checked proof. Paste the complete example.",
  rattle: "A public lemma of Rattle. Use its import line.",
  "rattle-lemmas":
    "A checked lemma of this library. Install the package, then import it.",
  "rattle-private":
    "No standalone import here. Read notice for crate exports and check the source for surrounding assumptions.",
  "link-only": "Proved in public projects. Read the sources.",
}

export function llmsText({
  version,
  rattleCommit,
  kinds,
  kindBytes,
  projects,
}: Manifest) {
  const lemmas = KIND_ORDER.reduce((sum, kind) => sum + kinds[kind], 0)
  return `# rattle-lemmas

> Has this Rattle or AnTT lemma been proved already, and how do I use it?
> ${lemmas} lemmas. Package version ${version}, Rattle ${rattleCommit}.

Ranked search needs Node 22 or newer:

    npx -y rattle-lemmas find '(xs : List A) -> length (reverse xs) = length xs'
    npx -y rattle-lemmas find length take
    npx -y rattle-lemmas show native.List.length-reverse

Add --json for JSON. As an MCP server: npx -y rattle-lemmas mcp, with the tools
find_lemma and show_lemma.

## Without Node

Fetch a list, pick an id, then fetch the lemma. Paths are relative to ${SITE_ORIGIN}/

${KIND_ORDER.map(
  (kind) =>
    `- [${kind}](${SITE_ORIGIN}/api/v1/kind/${kind}.jsonl): ${kinds[kind]} lemmas, ${megabytes(kindBytes[kind])}, one JSON object a line. ${KIND_USE[kind]}`
).join("\n")}
- [Lemmas proved again by many people](${SITE_ORIGIN}/top/): what not to prove once more.
- [Projects](${SITE_ORIGIN}/projects/): the ${projects} public repositories those proofs were found in.
- [Counts](${SITE_ORIGIN}/api/v1/kinds.json): lemmas of each kind, package version, Rattle revision.
- One lemma: ${SITE_ORIGIN}/api/v1/lemma/{slug}.json, the output of show --json. The page is lemma/{slug}/.
- [Old ids](${SITE_ORIGIN}/redirects.json): old slug to new slug.

A slug is the id when it has only ASCII letters, digits, dot, underscore and
hyphen. Otherwise every other character becomes _ and the slug ends in ~ and the
first 10 hex digits of the SHA-256 of the id.

## Using an answer

Compare the premises and definitions with your goal. Read notice when present.
If instead names a replacement, fetch that lemma and use its own instructions.
Merge project into antt-project.json and run steps from that directory.
Save one example or importFile as src/Lib.antt. If neither is present and
imports is nonempty, write the imports to that file, one per line.
If none is available, follow the source link. Check the file with antt check src.

- [Fields and setup](${USING_URL})
- [Source](${REPOSITORY_URL})
`
}

function megabytes(bytes: number) {
  return bytes >= 1e5
    ? `${(bytes / 1e6).toFixed(1)} MB`
    : `${Math.ceil(bytes / 1e3)} kB`
}
