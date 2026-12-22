import type { LemmaSource } from "./types.ts"

export function sourceUrl({ repo, commit, path, line }: LemmaSource) {
  return `https://github.com/${repo}/blob/${commit}/${path}#L${line}`
}

export function shortCommit(commit: string) {
  return commit.slice(0, 7)
}
