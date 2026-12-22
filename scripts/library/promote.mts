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
import { readJson, root } from '../../cli/paths.mts';
import { setupLibrary } from '../../cli/setup/setup.mts';
import { readQueue, readRetirements } from '../harvest/review.mts';
import { indexEcosystem, promoted } from '../index/index-ecosystem.mts';
import { writeIndex } from '../index/index-files.mts';
import { indexUpstream } from '../index/index-upstream.mts';
import { checkedAnswers } from './answers.mts';
import { prepare, readWitness, select } from './promotion.mts';
import { checkedCards, verifyCard } from './registry.mts';

setupLibrary();

const queue = readQueue();
const row = select(
  queue,
  process.argv[2],
  readAllCards(),
  readRetirements().map((r) => r.fingerprint),
);
const { values, positionals } = parseArgs({
  args: process.argv.slice(3),
  allowPositionals: true,
  options: { module: { type: 'string' } },
});
const { input, fallback, attribution } = await readWitness(row);
const { area, id, snapshot, append } = prepare(row, input, fallback, positionals, values.module);
const inventory = indexUpstream();
const { cards: declarations } = inventory;
const additions = [...promoted(), snapshot];
const families = indexEcosystem(declarations, additions);
if (declarations.some((card) => card.fingerprint === row.fingerprint)) {
  throw new Error('Already upstream');
}

const stage = mkdtempSync(join(tmpdir(), 'promotion-'));
const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;
try {
  cpSync(join(root, 'src'), join(stage, 'src'), { recursive: true });
  copyFileSync(join(root, 'antt-project.json'), join(stage, 'antt-project.json'));
  symlinkSync(join(root, '.cache'), join(stage, '.cache'), 'dir');
  const file = `src/${area}.antt`;
  const target = join(stage, file);
  if (!existsSync(target)) {
    const lib = join(stage, 'src/Lib.antt');
    writeFileSync(lib, `${readFileSync(lib, 'utf8').trimEnd()}\npub mod ${area}\n`);
  }
  const original = existsSync(target) ? readFileSync(target, 'utf8') : '';
  const updated = append(original);
  const offset =
    (updated.match(/^(?:from|use) /gm)?.length ?? 0) -
    (original.match(/^(?:from|use) /gm)?.length ?? 0);
  writeFileSync(target, updated);
  const registry = checkedCards(declarations, families, stage);
  const answers = checkedAnswers(declarations, registry, stage);
  const card = registry.find((c) => c.id === id && c.family === snapshot.id);
  if (!card || card.fingerprint !== row.fingerprint) throw new Error(`No accepted card for ${id}`);
  for (const existing of registry) {
    if (existing === card) continue;
    const stored = readJson<Registry>(join(root, 'data/cards', `${existing.id}.json`));
    if (existing.area === area) stored.line += offset;
    verifyCard(stored, existing);
  }
  const notice = join(root, attribution.file);
  const credits = readFileSync(notice, 'utf8');
  if (attribution.notices.length > 0) {
    // A fork can add to a shared notice. Keep its full text at its own pin,
    // including any additional notices on paths promoted from this revision.
    const manifest = join(root, 'data/apache-notices.json');
    const reviewed = readJson<Record<string, string[] | null>>(manifest);
    const key = `${row.source.repo}@${row.source.commit}`;
    reviewed[key] = [...new Set([...(reviewed[key] ?? []), ...attribution.notices])];
    writeFileSync(manifest, json(reviewed));
  }
  if (!credits.includes(attribution.text)) {
    writeFileSync(notice, `${credits.trimEnd()}\n\n${attribution.text}\n`);
  }
  writeFileSync(join(root, 'data/cards', `${id}.json`), json(card), { flag: 'wx' });
  for (const existing of registry) {
    if (offset && existing.area === area && existing !== card) {
      writeFileSync(join(root, 'data/cards', `${existing.id}.json`), json(existing));
    }
  }
  for (const name of [file, 'src/Lib.antt']) copyFileSync(join(stage, name), join(root, name));
  writeFileSync(join(root, 'data/promoted.json'), json(additions));
  writeIndex(inventory, families, registry, answers);
  console.log(card.imports.join('\n'));
  console.log('Run npm run regenerate before reviewing and committing the promotion.');
} finally {
  rmSync(stage, { recursive: true, force: true });
}
