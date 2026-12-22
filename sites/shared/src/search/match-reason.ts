import type { SearchResult } from "../lemma/types.ts"
import type { ResultNote } from "./protocol.ts"

// Why a result is here, said once above the results it is true of.
export function matchReason({ match }: SearchResult, { shared }: ResultNote) {
  switch (match) {
    case "same":
      return "Same goal"
    case "similar":
      return "Similar shape"
    case "name":
      return "Found by name"
    default:
      return shared.length
        ? `Uses ${shared.join(", ")}`
        : "Shares definitions with your query"
  }
}
