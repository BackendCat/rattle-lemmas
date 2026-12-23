import type { LemmaSource } from "./types.ts"
import { LemmaKind } from "./types.ts"

interface Named {
  id: string
  name: string
  kind: string
}

// Records of a statement found in other people's projects have no name.
const EVIDENCE_ID = /^(family|harvest)\./

export function isEvidence(id: string) {
  return EVIDENCE_ID.test(id)
}

export function lemmaTitle({ id, name }: { id: string; name: string }) {
  return isEvidence(id) ? "Unnamed statement" : name
}

// An id is the module, the name and, for a repeated name, a "~" suffix.
export function moduleOf({ id, name, kind }: Named) {
  if (kind === LemmaKind.TACTIC || kind === LemmaKind.LINK_ONLY) return null
  return id.slice(0, id.lastIndexOf(`.${name}`))
}

const UPSTREAM_REPOSITORY = "anthropics/rattle"

// People who proved the statement by hand in their own projects. Rattle's own
// declaration is among the sources and does not count.
export function authorsOf(sources: LemmaSource[]) {
  const others = sources.filter((source) => !isUpstream(source))
  return new Set(others.map(ownerOf)).size
}

export function ownerOf({ repo }: Pick<LemmaSource, "repo">) {
  return repo.split("/")[0]
}

export function isUpstream({ repo }: LemmaSource) {
  return repo === UPSTREAM_REPOSITORY
}
