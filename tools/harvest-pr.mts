import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { readJson, root } from "./paths.mts";

const path = "data/harvest-summary.json";
const { scan, families, outcomes } = readJson<{
  scan: { repositoriesSeen: number; pending: number; quarantined?: number };
  families: number;
  outcomes: { new: number; known: number };
}>(join(root, path));
const previous = JSON.parse(execFileSync("git", ["show", "HEAD:" + path], { cwd: root, encoding: "utf8" }));
const { GITHUB_SERVER_URL, GITHUB_REPOSITORY, GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT } = process.env;
const repo = GITHUB_SERVER_URL + "/" + GITHUB_REPOSITORY;
const run = repo + "/actions/runs/" + GITHUB_RUN_ID + "/attempts/" + GITHUB_RUN_ATTEMPT;

if (scan.pending) console.log(`**Partial scan.** ${scan.pending} reads pending, ${scan.quarantined ?? 0} quarantined. Evidence may be incomplete.\n`);
console.log(`| Harvest | Count |
| --- | ---: |
| Repositories seen | ${scan.repositoriesSeen} |
| Pending reads | ${scan.pending} |
| Families added this run | ${families - previous.families} |
| Baseline or family matches | ${outcomes.known} |
| Families with status \`new\` | ${outcomes.new} |

[The harvest run](${run}) passed \`npm run ci\` on these changes, including the installed package test.
A maintainer may need to approve the separate PR workflow.

Review against [the registry guide](${repo}/blob/HEAD/docs/INDEX.md#keeping-the-registry-current).

- [ ] Compare fingerprints, premises, conclusions and imports with existing hits.
- [ ] Check for two owners and distinct proof hashes. Verify the shortest permitted copy and keep null statements link-only.
- [ ] Leave promotion for a separate manual review of the proof, licence and notices.`);
