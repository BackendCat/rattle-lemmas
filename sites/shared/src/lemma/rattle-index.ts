// Rattle Index, https://safdafang.github.io/rattle-index/, sorts the projects
// by what they are for. Its data is CC0.
export interface RattleIndexEntry {
  category: string
  // The page of the project there.
  page: string
}

export interface RattleIndexSnapshot {
  // The day its data was made, as YYYY-MM-DD.
  madeOn: string
  // By owner/name; only the projects it lists.
  repositories: Record<string, RattleIndexEntry>
}
