import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { restoreCheckpoint, type Checkpoint } from "./checkpoint.mts";
import { root } from "./paths.mts";

const cache = join(root, ".cache/harvest.json");
const api = "repos/" + process.env.GITHUB_REPOSITORY + "/actions/";
const list = execFileSync("gh", ["api", api + "artifacts?per_page=100", "--paginate", "--jq",
  '.artifacts[] | select(.expired == false and .workflow_run.head_branch == "main" and ' +
  '.workflow_run.head_repository_id == .workflow_run.repository_id and (.name | startswith("harvest-v2-"))) | ' +
  '[.id,.workflow_run.id,.name] | @tsv'], { encoding: "utf8" });

const sources: Checkpoint[] = [];
const artifacts = list.trim().split("\n").filter(Boolean).map(line => line.split("\t"));
for (const [id, run, name] of artifacts.sort((a, b) => Number(b[0]) - Number(a[0]))) {
  if (!/^\d+$/.test(id) || !/^\d+$/.test(run) || !new RegExp("^harvest-v2-" + run + "-[0-9]+$").test(name)) continue;
  sources.push({ name, load() {
    const path = execFileSync("gh", ["api", api + "runs/" + run, "--jq", ".path"], { encoding: "utf8" });
    if (path.trim() !== ".github/workflows/harvest.yml") throw new Error("Unexpected workflow");
    const directory = mkdtempSync(join(tmpdir(), "harvest-restore-"));
    try {
      execFileSync("gh", ["run", "download", run, "--name", name, "--dir", directory]);
      return readFileSync(join(directory, "harvest.json"), "utf8");
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  } });
}
if (existsSync(cache)) {
  const local = { name: "Actions cache", load: () => readFileSync(cache, "utf8") };
  if (sources[0]?.name === process.env.CACHE_KEY) sources.unshift(local);
  else sources.push(local);
}
const state = restoreCheckpoint(sources, message => console.warn("::warning::" + message));
mkdirSync(join(root, ".cache"), { recursive: true });
writeFileSync(cache, JSON.stringify(state) + "\n");
