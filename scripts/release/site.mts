/**
 * Writes the JSON files of the public site: one file for each lemma, one list for each kind
 * and the redirects of renamed lemmas. The directory must not contain an earlier site.
 *
 * @example
 * npx tsx scripts/release/site.mts .cache/site
 * @module
 */

import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { Lemma } from '../../cli/catalog/card.mts';
import { sha256 } from '../../cli/catalog/fingerprint.mts';
import { writeRecords } from '../../cli/catalog/jsonl.mts';
import { readIndex } from '../../cli/catalog/read-index.mts';
import { RENAMES } from '../../cli/catalog/renames.mts';
import { RELEASE } from '../../cli/paths.mts';
import { type Listing, toListing } from '../../cli/show/output.mts';
import { createResolver } from '../../cli/show/resolve.mts';
import { createShow } from '../../cli/show/show.mts';

/** Returns a file name for an id, with a digest when characters had to be replaced. */
export function slug(id: string) {
  const safe = id.replace(/[^A-Za-z0-9._-]/gu, '_');
  return safe === id ? id : `${safe}~${sha256(id).slice(0, 10)}`;
}

export function writeSite(directory: string, cards: Lemma[]) {
  const listings = join(directory, 'api/v1/kind');
  for (const folder of [listings, join(directory, 'api/v1/lemma')]) {
    mkdirSync(folder, { recursive: true });
    const old = readdirSync(folder).find(
      (name) => name.endsWith('.json') || name.endsWith('.jsonl'),
    );
    if (old) {
      throw new Error(`Old site listing ${join(folder, old)}. Build in a clean directory.`);
    }
  }

  const show = createShow(cards);
  const resolve = createResolver(cards);
  const kinds = new Map<string, Listing[]>();
  const paths = new Set<string>();

  function write(path: string, value: unknown) {
    if (paths.has(path)) throw new Error(`Duplicate site path ${path}`);
    paths.add(path);
    mkdirSync(dirname(join(directory, path)), { recursive: true });
    writeFileSync(join(directory, path), `${JSON.stringify(value)}\n`);
  }

  for (const card of cards) {
    const resolved = resolve(card);
    write(`api/v1/lemma/${slug(card.id)}.json`, show(card.id));
    if (resolved.evidence) continue;
    const row = toListing(resolved);
    const rows = kinds.get(row.kind) ?? [];
    rows.push(row);
    kinds.set(row.kind, rows);
  }

  const counts: Record<string, number> = {};
  for (const [kind, results] of kinds) {
    writeRecords(join(listings, `${kind}.jsonl`), results);
    counts[kind] = results.length;
  }
  write('api/v1/kinds.json', { ...RELEASE, counts });
  write(
    'redirects.json',
    Object.fromEntries(RENAMES.map((rename) => [slug(rename.old), slug(rename.new)])),
  );
}

if (import.meta.main) {
  writeSite(process.argv[2] ?? '.cache/site', readIndex());
}
