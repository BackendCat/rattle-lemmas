import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { sha256, type Lemma } from "./card.ts";
import { createShow } from "./guide.mts";
import { envelope, listing } from "./output.mts";
import { readIndex, release } from "./query.mts";
import { createSubstituteLookup } from "./rank.mts";
import { renames } from "./renames.mts";

export function slug(id: string) {
  const safe = id.replace(/[^A-Za-z0-9._-]/gu, "_");
  return safe === id ? id : safe + "~" + sha256(id).slice(0, 10);
}

export function writeSite(directory: string, cards: Lemma[]) {
  const show = createShow(cards);
  const substitute = createSubstituteLookup(cards);
  const kinds = new Map<string, ReturnType<typeof listing>[]>();
  const paths = new Set<string>();
  function write(path: string, value: unknown) {
    if (paths.has(path)) throw new Error("Duplicate site path " + path);
    paths.add(path);
    mkdirSync(dirname(join(directory, path)), { recursive: true });
    writeFileSync(join(directory, path), JSON.stringify(value) + "\n");
  }
  for (const card of cards) {
    const rows = kinds.get(card.kind) ?? [];
    rows.push(listing(card, substitute(card)));
    kinds.set(card.kind, rows);
    write("api/v1/lemma/" + slug(card.id) + ".json", show(card.id));
  }
  for (const [kind, results] of kinds) write("api/v1/kind/" + kind + ".json", envelope(release, results));
  write("redirects.json", Object.fromEntries(renames.map(r => [slug(r.old), slug(r.new)])));
}

if (import.meta.main) writeSite(process.argv[2] ?? ".cache/site", readIndex());
