import { resolve } from "node:path"

export const REPOSITORY = resolve(import.meta.dirname, "../../..")
export const SITES = resolve(import.meta.dirname, "../..")
export const DATA = resolve(import.meta.dirname, "../data")
export const DIST = resolve(SITES, "dist")
export const RATTLE_INDEX_SNAPSHOT = resolve(
  import.meta.dirname,
  "../snapshots/rattle-index.json"
)
export const GITHUB_SNAPSHOT = resolve(
  import.meta.dirname,
  "../snapshots/github-projects.json"
)
