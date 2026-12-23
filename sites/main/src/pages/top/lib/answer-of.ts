import { LemmaKind } from "@site/shared/lemma"
import type { TopLemma } from "@site/shared/lemma"

const LIBRARY_ID = "rattle_lemmas."
const TACTIC_ID = "tactic."

// Whether proving it again was needed, in a few words.
export function answerOf({
  kind,
  paste,
  instead = "",
}: Pick<TopLemma, "kind" | "paste" | "instead">) {
  if (!paste) return "no ready answer yet"
  if (kind === LemmaKind.TACTIC || instead.startsWith(TACTIC_ID))
    return "one tactic"
  if (kind === LemmaKind.LIBRARY || instead.startsWith(LIBRARY_ID))
    return "in rattle-lemmas"
  return "in Rattle: one import"
}
