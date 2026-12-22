import { lemmaSlug } from "../lemma/slug.ts"
import type { SearchResult } from "../lemma/types.ts"

// A record found by its own id opens on its own page, with the evidence.
export function resultSlug({ id, evidence }: SearchResult) {
  return lemmaSlug(evidence?.id ?? id)
}
