// What GitHub says about a project, as it was on one day.
export interface GithubFacts {
  stars: number
  // ISO time of the last push to any branch.
  pushedAt: string
  description: string | null
}

export interface GithubSnapshot {
  // The day it was read, as YYYY-MM-DD.
  takenOn: string
  // By owner/name. Null for a repository that is gone or private now.
  repositories: Record<string, GithubFacts | null>
}
