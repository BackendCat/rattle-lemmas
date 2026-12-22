import { additions, git } from "./append-only.mts";

// Actions supplies the PR base or the tip before a push to main (possibly several commits).
function base() {
  const revision = process.env.QUEUE_BASE;
  if (revision) {
    if (!/^[0-9a-f]{40}$/.test(revision)) throw new Error("Invalid queue base revision");
    return revision;
  }
  const refs = git("for-each-ref", "--format=%(refname)", "refs/remotes/origin/main", "refs/heads/main").trim().split("\n");
  const main = refs.includes("refs/remotes/origin/main") ? "refs/remotes/origin/main" : "refs/heads/main";
  const ancestor = git("merge-base", "HEAD", main).trim();
  return ancestor === git("rev-parse", "HEAD").trim() ? "HEAD^1" : ancestor;
}

additions("data/queue.json");
additions("data/queue.json", base());
