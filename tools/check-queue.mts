import { additions, checkEntries, git } from "./append-only.mts";

// Actions supplies the PR base or the tip before a push to main (possibly several commits).
function base() {
  const revision = process.env.QUEUE_BASE;
  if (revision) {
    if (!/^[0-9a-f]{40}$/.test(revision)) throw new Error("Invalid queue base revision");
    return revision === "0".repeat(40) ? undefined : revision;
  }
  const [head, parent] = git("rev-list", "--parents", "-1", "HEAD").trim().split(" ");
  if (!parent) return;
  const refs = git("for-each-ref", "--format=%(refname)", "refs/remotes/origin/main", "refs/heads/main").trim().split("\n");
  const main = refs.includes("refs/remotes/origin/main") ? "refs/remotes/origin/main" : "refs/heads/main";
  const ancestor = git("merge-base", "HEAD", main).trim();
  return ancestor === head ? parent : ancestor;
}

function check(revision: string) {
  // ls-tree returns no entry for an absent file, but fails for an unavailable commit.
  const queue = "data/queue.json", proofs = "data/queue-proofs.json";
  const files = git("ls-tree", "--name-only", revision + "^{commit}", "--", queue, proofs).split("\n");
  if (files.includes(queue)) additions(queue, revision);
  if (files.includes(proofs)) checkEntries(proofs, revision);
}

if (git("rev-parse", "--is-shallow-repository").trim() === "true") {
  throw new Error("Queue checks require full history. Run git fetch --unshallow or use fetch-depth: 0 in Actions.");
}
check("HEAD");
const baseline = base();
if (baseline) check(baseline);
