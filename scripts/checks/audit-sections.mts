/**
 * Finds the public lemmas with section or module parameters whose printed statement AnTT does
 * not accept, and writes them to `data/unprintable.json`. Run it after a change of `UPSTREAM`,
 * before the index is rebuilt.
 *
 * Named modules are checked through public imports. Anonymous sections are checked by aliases
 * appended outside the section in a disposable copy.
 *
 * @example
 * ```sh
 * npx tsx scripts/checks/audit-sections.mts
 * ```
 * @module
 */

import {
  copyFileSync,
  cpSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Upstream } from '../../cli/catalog/card.mts';
import { CHECKOUT, ROOT, UPSTREAM } from '../../cli/paths.mts';
import { mountSpecs } from '../../cli/setup/specs.mts';
import { stripComments } from '../index/declarations.mts';
import { indexUpstream } from '../index/index-upstream.mts';
import { writeJson } from '../json.mts';
import { type Report, runReport } from './antt.mts';
import { auditConsumers, sourceRoot } from './audit-consumers.mts';
import { appendedAlias } from './consumer-files.mts';

const SPECS = 'Rattle';
const PROBE = 'signatureProbe';

const parameterized = new Set<Upstream>();
const inventory = indexUpstream(parameterized);
const { cards, named, projects } = inventory;
const unavailable = auditConsumers(inventory);

const scratch = mkdtempSync(join(tmpdir(), 'lemma-sections-'));
try {
  const directories = projects.map(sourceRoot);
  copySources(directories);

  const probes = cards.filter((card) => parameterized.has(card) && !named.has(card));
  for (const card of probes) appendProbe(card);

  const admitted = new Set<string>();
  for (const directory of [...directories, SPECS]) {
    const { report } = runReport(join(scratch, directory), '--declared');
    for (const name of admittedProbes(report)) admitted.add(name);
  }

  const missing = probes.filter((card) => !admitted.has(`${card.module}.${PROBE}${card.line}`));
  const hidden = [...missing, ...unavailable].map((card) => `${card.module}.${card.name}`).sort();
  console.log(`${parameterized.size} parameterized signatures, ${hidden.length} unavailable`);
  writeJson(join(ROOT, 'data/unprintable.json'), { upstream: UPSTREAM, hidden });
} finally {
  rmSync(scratch, { recursive: true, force: true });
}

function copySources(directories: string[]) {
  const crates = readdirSync(join(CHECKOUT, 'rattle/library'));
  mountSpecs(
    join(scratch, SPECS),
    crates.filter((crate) => crate !== 'third_party'),
  );
  for (const directory of directories) {
    const source = join(CHECKOUT, directory);
    const target = join(scratch, directory);
    cpSync(join(source, 'src'), join(target, 'src'), { recursive: true, dereference: true });
    copyFileSync(join(source, 'antt-project.json'), join(target, 'antt-project.json'));
  }
}

function appendProbe(card: Upstream) {
  const file = join(scratch, card.path.replace(/^rattle\/library\//, `${SPECS}/src/`));
  const source = readFileSync(file, 'utf8');
  const text = appendedAlias(card, stripComments(source), `${PROBE}${card.line}`);
  // Some pinned sources are symlinks. Replace the scratch entry itself.
  writeFileSync(`${file}.probe`, `${source}\n${text}`);
  renameSync(`${file}.probe`, file);
}

function admittedProbes({ modules, declared }: Report): string[] {
  return modules.flatMap(({ name: module, declaration_reports }) => {
    const refused = new Set(
      declaration_reports.filter(({ status }) => status !== 'admitted').map(({ name }) => name),
    );
    const probes = (declared[module] ?? []).filter((name) => name.startsWith(PROBE));
    return probes.filter((name) => !refused.has(name)).map((name) => `${module}.${name}`);
  });
}
