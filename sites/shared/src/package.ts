// The only door to the package. Everything exported as a value here runs in
// the browser, so it must stay free of Node modules.
export { MODES, QueryMode as PackageMode } from "../../../cli/query/query.mts"
export { createPlanner, searchError } from "../../../cli/query/plan.mts"
export { normalizeQuery } from "../../../cli/query/spelling.mts"
export { createReplies } from "../../../cli/search/reply.mts"
export { exampleFile } from "../../../cli/show/output.mts"
export { followUp } from "../../../cli/show/shell.mts"
export type { Lemma as IndexCard } from "../../../cli/catalog/card.mts"
export type { Release } from "../../../cli/paths.mts"
export type { Query } from "../../../cli/query/query.mts"
export type { SearchReply } from "../../../cli/search/reply.mts"
export type { SearchResult } from "../../../cli/search/result.mts"
export type { Guide } from "../../../cli/show/show.mts"
