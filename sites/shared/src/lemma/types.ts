import type { Guide, Release } from "../package.ts"
import type { GithubFacts } from "./github.ts"
import type { RattleIndexEntry } from "./rattle-index.ts"
import type { Topic } from "./topic.ts"

// Wire values of the package; they flow through unchanged.
export const LemmaKind = {
  TACTIC: "tactic",
  RATTLE: "rattle",
  LIBRARY: "rattle-lemmas",
  PRIVATE: "rattle-private",
  LINK_ONLY: "link-only",
} as const
export type LemmaKind = (typeof LemmaKind)[keyof typeof LemmaKind]

// The order a reader should try them in.
export const KIND_ORDER: LemmaKind[] = Object.values(LemmaKind)

// What `show --json` and `find --json` print.
export type Lemma = Guide
export type { SearchReply, SearchResult } from "../package.ts"
export type LemmaSource = Lemma["sources"][number]

// One lemma in a list.
export interface LemmaSummary {
  id: string
  name: string
  module: string | null
  topic: Topic
  kind: LemmaKind
  checked: boolean
  statement: string | null
  authors: number
  // Short names of the main definitions it uses.
  tags: string[]
  // An import line or a complete example.
  paste: string | null
}

// Another lemma with exactly the same statement.
export type LemmaTwin = Pick<LemmaSummary, "id" | "name" | "kind">

export interface KindModules {
  kind: LemmaKind
  count: number
  modules: { module: string; slug: string; count: number }[]
}

export interface ModuleList {
  kind: LemmaKind
  module: string
  items: LemmaSummary[]
}

// A list of what everybody proves again starts here.
export const MIN_TOP_AUTHORS = 5

export interface TopLemma extends LemmaSummary {
  moduleParameters?: string
  // The lemma that `paste` belongs to, when this one cannot be imported.
  instead?: string
}

export interface ProjectSummary {
  // owner/name on GitHub.
  repo: string
  licences: string[]
  // Lemmas with a proof there, by their number in the whole list, so that a
  // group of projects can count each one once.
  lemmas: number[]
  // Those to import from Rattle or this library, or to paste.
  ready: number[]
  // Absent when Rattle Index does not list it.
  category?: string
  // Null when GitHub does not have it any more, absent when the snapshot was
  // taken before the project was listed.
  github?: GithubFacts | null
}

export interface ProjectList {
  // The day the facts from GitHub were read, as YYYY-MM-DD.
  githubReadOn: string
  // The day Rattle Index made its data.
  categoriesMadeOn: string
  projects: ProjectSummary[]
}

export interface ProjectLemma extends LemmaSummary {
  // It, or another lemma in its place, can be imported or pasted.
  ready: boolean
  places: LemmaSource[]
}

export interface Project {
  repo: string
  licences: string[]
  lemmas: ProjectLemma[]
  rattleIndex?: RattleIndexEntry
}

// What people proved although it was proved already.
export interface RepeatedFacts {
  // Proofs of a fact that Rattle or another author has too: an author counts
  // once for a fact, and the first author of a fact that Rattle lacks does not.
  proofs: number
  // Facts that two or more authors proved.
  facts: number
  // Those that can be imported or pasted now.
  answered: number
  // Authors with a proof of any of the facts.
  authors: number
}

export interface Manifest extends Release {
  commit: string
  kinds: Record<LemmaKind, number>
  // Lemmas and the evidence records that point at them.
  records: number
  checked: number
  families: number
  // Public repositories with a proof of a listed lemma.
  projects: number
  // Those that GitHub does not show any more.
  goneProjects: string[]
  repeated: RepeatedFacts
  scan: { through: string; repositoriesSeen: number; pending: number }
  // Bytes as downloaded: the search index is compressed, the listings are not.
  indexBytes: number
  kindBytes: Record<LemmaKind, number>
}
