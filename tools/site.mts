import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { sha256, type Lemma } from "./card.ts";
import { createShow } from "./guide.mts";
import { envelope, listing } from "./output.mts";
import { readIndex, release } from "./query.mts";
import { createResolver } from "./rank.mts";
import { renames } from "./renames.mts";

export function slug(id: string) {
  const safe = id.replace(/[^A-Za-z0-9._-]/gu, "_");
  return safe === id ? id : safe + "~" + sha256(id).slice(0, 10);
}

export function writeSite(directory: string, cards: Lemma[]) {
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
  for (const [kind, results] of kinds) write("api/v1/kind/" + kind + ".json", envelope(release, results));
  write("redirects.json", Object.fromEntries(renames.map(r => [slug(r.old), slug(r.new)])));
}

if (import.meta.main) writeSite(process.argv[2] ?? ".cache/site", readIndex());
