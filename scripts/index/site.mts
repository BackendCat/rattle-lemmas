import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { sha256, type Lemma } from "../../cli/catalog/card.mts";
import { createShow } from "../../cli/show/show.mts";
import { writeRecords } from "../../cli/catalog/jsonl.mts";
import { listing } from "../../cli/show/output.mts";
import { readIndex } from "../../cli/catalog/read-index.mts";
import { release } from "../../cli/paths.mts";
import { createResolver } from "../../cli/search/rank.mts";
import { renames } from "../../cli/catalog/renames.mts";

export function slug(id: string) {
  const safe = id.replace(/[^A-Za-z0-9._-]/gu, "_");
  return safe === id ? id : safe + "~" + sha256(id).slice(0, 10);
}

export function writeSite(directory: string, cards: Lemma[]) {
  const listings = join(directory, "api/v1/kind");
  mkdirSync(listings, { recursive: true });
  const old = readdirSync(listings).find(name => name.endsWith(".json"));
  if (old) throw new Error("Old site listing " + join(listings, old) + ". Build in a clean directory.");
  const show = createShow(cards);
  const resolve = createResolver(cards);
  const kinds = new Map<string, ReturnType<typeof listing>[]>();
  const paths = new Set<string>();
  function write(path: string, value: unknown) {
    if (paths.has(path)) throw new Error("Duplicate site path " + path);
    paths.add(path);
    mkdirSync(dirname(join(directory, path)), { recursive: true });
    writeFileSync(join(directory, path), JSON.stringify(value) + "\n");
  }
  for (const card of cards) {
    const resolved = resolve(card);
    write("api/v1/lemma/" + slug(card.id) + ".json", show(card.id));
    if (resolved.evidence) continue;
    const row = listing(resolved);
    const rows = kinds.get(row.kind) ?? [];
    rows.push(row);
    kinds.set(row.kind, rows);
  }
  const counts: Record<string, number> = {};
  for (const [kind, results] of kinds) {
    writeRecords(join(listings, kind + ".jsonl"), results);
    counts[kind] = results.length;
  }
  write("api/v1/kinds.json", { ...release, counts });
  write("redirects.json", Object.fromEntries(renames.map(r => [slug(r.old), slug(r.new)])));
}

if (import.meta.main) writeSite(process.argv[2] ?? ".cache/site", readIndex());
