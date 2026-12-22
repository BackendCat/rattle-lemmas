import { join } from "node:path";
import type { Queued } from "./candidates.mts";
import { readJson, root } from "./paths.mts";
import { checkProposal, removalsPath } from "./review.mts";

const previous = join(root, ".cache/previous");
checkProposal(readJson<Queued[]>(join(previous, "queue.json")), readJson(join(root, "data/queue.json")),
  readJson(join(previous, "answers.json")), readJson(removalsPath));
