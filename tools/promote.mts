import "./setup.mts";
import { copyFileSync, cpSync, existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Queued } from "./candidates.mts";
import { indexEcosystem, promoted } from "./index-ecosystem.mts";
import { writeIndex } from "./index-files.mts";
import { indexUpstream } from "./index-upstream.mts";
import { readJson, root } from "./paths.mts";
import { prepare, readWitness, select } from "./promotion.mts";
import { checkedCards, verifyCard } from "./registry.mts";

const path = join(root, "data/queue.json");
const queue = readJson<Queued[]>(path);
const row = select(queue, process.argv[2]);
const { input, fallback } = await readWitness(row);
const { area, id, snapshot, append } = prepare(row, input, fallback);
const { cards: declarations, projects } = indexUpstream();
const additions = [...promoted(), snapshot];
const families = indexEcosystem(declarations, additions);
if (declarations.some(card => card.fingerprint === row.fingerprint)) throw new Error("Already upstream");

const stage = mkdtempSync(join(root, ".cache/promotion-"));
const json = (value: unknown) => JSON.stringify(value, null, 2) + "\n";
try {
  cpSync(join(root, "src"), join(stage, "src"), { recursive: true });
  copyFileSync(join(root, "antt-project.json"), join(stage, "antt-project.json"));
  symlinkSync(join(root, ".cache"), join(stage, ".cache"), "dir");
  const file = "src/" + area + ".antt";
  const target = join(stage, file);
  if (!existsSync(target)) {
    const lib = join(stage, "src/Lib.antt");
    writeFileSync(lib, readFileSync(lib, "utf8").trimEnd() + "\npub mod " + area + "\n");
  }
  writeFileSync(target, append(existsSync(target) ? readFileSync(target, "utf8") : ""));
  const registry = checkedCards(declarations, families, stage);
  const card = registry.find(c => c.id === id && c.family === snapshot.id);
  if (!card || card.fingerprint !== row.fingerprint) throw new Error("No accepted card for " + id);
  for (const existing of registry) {
    if (existing !== card) verifyCard(readJson(join(root, "cards", existing.id + ".json")), existing);
  }
  writeFileSync(join(root, "cards", id + ".json"), json(card), { flag: "wx" });
  for (const name of [file, "src/Lib.antt"]) copyFileSync(join(stage, name), join(root, name));
  writeFileSync(join(root, "data/promoted.json"), json(additions));
  row.status = "registry";
  writeFileSync(path, json(queue));
  writeIndex(declarations, projects, families, registry);
  console.log(card.import);
} finally {
  rmSync(stage, { recursive: true, force: true });
}
