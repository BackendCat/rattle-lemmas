/**
 * Adds a proof from the review queue to this library, after AnTT has accepted the library with
 * it. Changes `src/`, `data/cards`, `data/review/promoted.json`, the index and the licence notices.
 * Run `npm run regenerate` afterwards.
 *
 * Takes the fingerprint of the family, or a unique prefix, then the names of private helpers
 * that the proof needs. `--module` names the file in `src/` when the usual one does not fit.
 *
 * @example
 * ```sh
 * npm run promote -- b82a8a6163a7 helper --module Nat
 * ```
 * @module
 */

import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import type { Registry } from '../../cli/catalog/card.mts';
import { readAllCards } from '../../cli/catalog/read-index.mts';
import { ROOT, readJson } from '../../cli/paths.mts';
import { setupLibrary } from '../../cli/setup/setup.mts';
import { readQueue, readRetirements } from '../harvest/review.mts';
import { readPromoted } from '../harvest/reviewed-families.mts';
import { checkedAnswers } from '../index/answers.mts';
import { addEvidence, indexEcosystem } from '../index/index-ecosystem.mts';
import { addExamples, writeIndex } from '../index/index-files.mts';
import { indexUpstream } from '../index/index-upstream.mts';
import { checkedCards, linkFamilies, verifyCard } from '../index/registry.mts';
import { writeJson } from '../shared/json.mts';
import { type Attribution, appendDeclaration, prepare, readWitness, select } from './promotion.mts';

const LIBRARY_ROOT = 'src/Lib.antt';

setupLibrary();

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { module: { type: 'string' } },
});
const [fingerprint, ...helpers] = positionals;
const retired = readRetirements().map((retirement) => retirement.fingerprint);
const row = select(readQueue(), fingerprint, readAllCards(), retired);
const { input, fallback, attribution } = await readWitness(row);
const prepared = prepare(row, input, fallback, helpers, values.module);
const { area, id, snapshot } = prepared;

const inventory = indexUpstream();
const additions = [...readPromoted(), snapshot];
const families = indexEcosystem(inventory.cards, additions);
addEvidence(inventory.cards, families);
if (inventory.cards.some((card) => card.fingerprint === row.fingerprint)) {
  throw new Error('Already upstream');
}

const stage = mkdtempSync(join(tmpdir(), 'promotion-'));
try {
  copyLibrary(stage);
  const file = `src/${area}.antt`;
  const addedLines = stageDeclaration(join(stage, file));

  const registry = checkedCards(inventory.cards, families, stage);
  linkFamilies(families, registry);
  const answers = checkedAnswers(inventory.cards, registry, stage);
  const card = registry.find((entry) => entry.id === id && entry.family === snapshot.id);
  if (!card || card.fingerprint !== row.fingerprint) {
    throw new Error(`No accepted card for ${id}`);
  }

  // New imports push the other declarations of the file down.
  const others = registry.filter((entry) => entry !== card);
  for (const other of others) {
    const stored = readJson<Registry>(cardPath(other.id));
    if (other.area === area) {
      stored.line += addedLines;
    }
    verifyCard(stored, other);
  }

  writeAttribution(attribution);
  writeJson(cardPath(id), card, { flag: 'wx' });
  const moved = addedLines === 0 ? [] : others.filter((other) => other.area === area);
  for (const other of moved) {
    writeJson(cardPath(other.id), other);
  }
  for (const name of [file, LIBRARY_ROOT]) {
    copyFileSync(join(stage, name), join(ROOT, name));
  }

  writeJson(join(ROOT, 'data/review/promoted.json'), additions);
  addExamples(inventory.cards, families, registry, answers);
  writeIndex(inventory, families, registry, answers);

  console.log(card.imports.join('\n'));
  console.log('Run npm run regenerate before reviewing and committing the promotion.');
} finally {
  rmSync(stage, { recursive: true, force: true });
}

function copyLibrary(directory: string) {
  cpSync(join(ROOT, 'src'), join(directory, 'src'), { recursive: true });
  copyFileSync(join(ROOT, 'antt-project.json'), join(directory, 'antt-project.json'));
  symlinkSync(join(ROOT, '.cache'), join(directory, '.cache'), 'dir');
}

/** Returns the number of import lines that the declaration brought along. */
function stageDeclaration(target: string): number {
  const isNew = !existsSync(target);
  if (isNew) {
    const library = join(stage, LIBRARY_ROOT);
    writeFileSync(library, `${readFileSync(library, 'utf8').trimEnd()}\npub mod ${area}\n`);
  }

  const original = isNew ? '' : readFileSync(target, 'utf8');
  const updated = appendDeclaration(original, prepared);
  writeFileSync(target, updated);
  return importCount(updated) - importCount(original);
}

function importCount(text: string): number {
  return text.match(/^(?:from|use) /gm)?.length ?? 0;
}

function writeAttribution({ file, text, notices }: Attribution) {
  if (notices.length > 0) {
    // A fork can add to a shared notice. Keep its full text at its own pin,
    // including any additional notices on paths promoted from this revision.
    const path = join(ROOT, 'data/review/apache-notices.json');
    const reviewed = readJson<Record<string, string[] | null>>(path);
    const pin = `${row.source.repo}@${row.source.commit}`;
    reviewed[pin] = [...new Set([...(reviewed[pin] ?? []), ...notices])];
    writeJson(path, reviewed);
  }

  const credits = readFileSync(join(ROOT, file), 'utf8');
  if (!credits.includes(text)) {
    writeFileSync(join(ROOT, file), `${credits.trimEnd()}\n\n${text}\n`);
  }
}

function cardPath(card: string): string {
  return join(ROOT, 'data/cards', `${card}.json`);
}
