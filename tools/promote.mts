import { setupLibrary } from "./setup.mts";
import { checkedAnswers } from "./answers.mts";
import { copyFileSync, cpSync, existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { parseArgs } from "node:util";
import { join } from "node:path";
import type { Registry } from "./card.ts";
import type { Queued } from "./candidates.mts";
import { records } from "./jsonl.mts";
import { indexEcosystem, promoted } from "./index-ecosystem.mts";
import { writeIndex } from "./index-files.mts";
import { indexUpstream } from "./index-upstream.mts";
import { readJson, root } from "./paths.mts";
import { prepare, readWitness, select } from "./promotion.mts";
import { readAllCards } from "./query.mts";
import { readRetirements } from "./review.mts";
import { checkedCards, verifyCard } from "./registry.mts";

setupLibrary();

const path = join(root, "data/queue.jsonl");
const queue = records<Queued>(path, { unique: "fingerprint" });
const row = select(queue, process.argv[2], readAllCards(), readRetirements().map(r => r.fingerprint));
const { values, positionals } = parseArgs({ args: process.argv.slice(3), allowPositionals: true,
  options: { module: { type: "string" } } });
const { input, fallback, attribution } = await readWitness(row);
const { area, id, snapshot, append } = prepare(row, input, fallback, positionals, values.module);
const { cards: declarations, projects } = indexUpstream();
const additions = [...promoted(), snapshot];
const families = indexEcosystem(declarations, additions);
if (declarations.some(card => card.fingerprint === row.fingerprint)) throw new Error("Already upstream");

const stage = mkdtempSync(join(tmpdir(), "promotion-"));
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
  const original = existsSync(target) ? readFileSync(target, "utf8") : "";
  const updated = append(original);
  const offset = (updated.match(/^(?:from|use) /gm)?.length ?? 0) - (original.match(/^(?:from|use) /gm)?.length ?? 0);
  writeFileSync(target, updated);
  const registry = checkedCards(declarations, families, stage);
  const answers = checkedAnswers(declarations, registry, stage);
  const card = registry.find(c => c.id === id && c.family === snapshot.id);
  if (!card || card.fingerprint !== row.fingerprint) throw new Error("No accepted card for " + id);
  for (const existing of registry) {
    if (existing === card) continue;
    const stored = readJson<Registry>(join(root, "cards", existing.id + ".json"));
    if (existing.area === area) stored.line += offset;
    verifyCard(stored, existing);
  }
  const notice = join(root, attribution.file);
  const credits = readFileSync(notice, "utf8");
  if (attribution.notices.length) {
    // A fork can add to a shared notice. Keep its full text at its own pin,
    // including any additional notices on paths promoted from this revision.
    const manifest = join(root, "data/apache-notices.json");
    const reviewed = readJson<Record<string, string[] | null>>(manifest);
    const key = row.source.repo + "@" + row.source.commit;
    reviewed[key] = [...new Set([...(reviewed[key] ?? []), ...attribution.notices])];
    writeFileSync(manifest, json(reviewed));
  }
  if (!credits.includes(attribution.text)) {
    writeFileSync(notice, credits.trimEnd() + "\n\n" + attribution.text + "\n");
  }
  writeFileSync(join(root, "cards", id + ".json"), json(card), { flag: "wx" });
  for (const existing of registry) {
    if (offset && existing.area === area && existing !== card) {
      writeFileSync(join(root, "cards", existing.id + ".json"), json(existing));
    }
  }
  for (const name of [file, "src/Lib.antt"]) copyFileSync(join(stage, name), join(root, name));
  writeFileSync(join(root, "data/promoted.json"), json(additions));
  writeIndex(declarations, projects, families, registry, answers);
  console.log(card.imports.join("\n"));
  console.log("Run npm run regenerate before reviewing and committing the promotion.");
} finally {
  rmSync(stage, { recursive: true, force: true });
}
