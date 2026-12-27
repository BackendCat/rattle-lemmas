import { exampleFile } from "../package.ts"
import type { IndexCard } from "../package.ts"
import { definitionTags } from "./definition-tags.ts"
import { authorsOf, moduleOf } from "./identity.ts"
import { topicOf } from "./topic.ts"
import { LemmaKind } from "./types.ts"
import type { LemmaSummary } from "./types.ts"

export function summarize(card: IndexCard): LemmaSummary {
  const { id, name, kind, checked, statement, names, sources } = card
  const module = moduleOf(card)
  return {
    id,
    name,
    module,
    topic: topicOf({ module, uses: names }),
    kind,
    checked,
    statement,
    authors: authorsOf(sources),
    tags: definitionTags(names),
    ...(card.moduleParameters && { moduleParameters: card.moduleParameters }),
    ...(card.notice && { notice: card.notice }),
    paste:
      card.kind === LemmaKind.TACTIC
        ? exampleFile(card)
        : (card.imports?.join("\n") ?? null),
  }
}

// A record that only adds evidence to a declaration is not one more lemma.
export function isListed(card: IndexCard) {
  return !("declaration" in card || "library" in card)
}
