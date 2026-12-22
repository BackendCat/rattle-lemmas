import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { readJson, root } from "./paths.mts";

const path = "data/harvest-summary.json";
const { scan, families, outcomes } = readJson<{
  scan: { repositoriesSeen: number; pending: number; missed: number };
  families: number;
  outcomes: { new: number; known: number };
}>(join(root, path));
const committed = (file: string) => execFileSync("git", ["show", "HEAD:" + file],
  { cwd: root, encoding: "utf8", maxBuffer: 64 << 20 });
const previous = JSON.parse(committed(path));
function additions(file: string) {
  const before = committed(file);
  const length = JSON.parse(before).length;
  const after = readJson<unknown[]>(join(root, file));
  if (JSON.stringify(after.slice(0, length), null, 2) + "\n" !== before) {
    throw new Error("Changed committed rows in " + file);
  }
  return after.length - length;
}
const added = additions("data/queue.json");
const extra = additions("data/harvest-witnesses.json");
if (!(added || extra) || families - previous.families !== added) throw new Error("Expected only additions");
const { GITHUB_SERVER_URL, GITHUB_REPOSITORY, GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT } = process.env;
const review = process.env.REVIEW_URL;
if (!review) throw new Error("Missing review artifact URL");
const repo = GITHUB_SERVER_URL + "/" + GITHUB_REPOSITORY;
const run = repo + "/actions/runs/" + GITHUB_RUN_ID + "/attempts/" + GITHUB_RUN_ATTEMPT;

if (scan.pending || scan.missed) console.log(`**Partial scan.** ${scan.pending} unread repositories and ${scan.missed} missed lookups.\n`);
console.log(`| Harvest | Count |
| --- | ---: |
| Repositories seen | ${scan.repositoriesSeen} |
| Unread repositories | ${scan.pending} |
| Net families added relative to main | ${added} |
| Additional locations for existing families | ${extra} |
| Baseline or family matches | ${outcomes.known} |
| Families with status \`new\` | ${outcomes.new} |

[The harvest run](${run}) passed \`npm run ci\` on these changes, including the installed package test.
A maintainer may need to approve the separate PR workflow.

Review against [the registry guide](${repo}/blob/HEAD/docs/INDEX.md#keeping-the-registry-current).

- [ ] Compare fingerprints, premises, conclusions and imports with existing hits.
- [ ] Check [new locations, proof hashes and normalized lengths](${review}).
- [ ] For new families verify two owners, distinct proofs and the shortest permitted copy in this scan.
- [ ] Review additional locations separately. Keep existing rows and withheld text unchanged.
- [ ] Leave promotion for a separate manual review of the proof, licence and notices.`);
