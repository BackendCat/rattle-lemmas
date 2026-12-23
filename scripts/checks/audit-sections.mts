/**
 * Finds the public lemmas with section or module parameters whose printed statement AnTT does
 * not accept outside the section, and checks whether they can be imported all the same. Writes
 * both groups to `data/rattle/unprintable.json`, from which the index takes the notice on their cards.
 * Run it after a change of `UPSTREAM`, before the index is rebuilt.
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
import { sectionAlias } from '../index/consumer-files.mts';
import { indexUpstream, type Unprintable } from '../index/index-upstream.mts';
import { type Report, runReport } from '../shared/antt.mts';
import { writeJson } from '../shared/json.mts';
import { auditImports, auditParameterized, sourceRoot } from './audit-consumers.mts';

const SPECS = 'Rattle';
const PROBE = 'signatureProbe';

// The list of an earlier audit would hide lemmas from this one.
const inventory = indexUpstream({ upstream: UPSTREAM, asWritten: [], refused: {} });
const { parameterized, projects, sections } = inventory;
const unavailable = auditParameterized(inventory);

const scratch = mkdtempSync(join(tmpdir(), 'lemma-sections-'));
try {
  const directories = projects.map(sourceRoot);
  copySources(directories);

  const probes = [...parameterized].filter((card) => !card.moduleParameters);
  for (const card of probes) {
    appendProbe(card);
  }

  const admitted = new Set<string>();
  for (const directory of [...directories, SPECS]) {
    const { report } = runReport(join(scratch, directory), '--declared');
    for (const name of admittedProbes(report)) {
      admitted.add(name);
    }
  }

  const missing = probes.filter((card) => !admitted.has(`${card.module}.${PROBE}${card.line}`));
  const unprintable = [...missing, ...unavailable].sort(byName);
  const refusals = auditImports(inventory, unprintable);
  const record: Unprintable = {
    upstream: UPSTREAM,
    asWritten: unprintable.filter((card) => !refusals.has(card)).map(sourceName),
    refused: Object.fromEntries([...refusals].map(([card, needs]) => [sourceName(card), needs])),
  };
  writeJson(join(ROOT, 'data/rattle/unprintable.json'), record);
  console.log(
    `${parameterized.size} parameterized signatures, ${record.asWritten.length} shown as written,`,
    `${refusals.size} without a usable import`,
  );
} finally {
  rmSync(scratch, { recursive: true, force: true });
}

function byName(left: Upstream, right: Upstream): number {
  return sourceName(left) < sourceName(right) ? -1 : 1;
}

/** The id of a card before equal ones are told apart. */
function sourceName({ module, name }: Upstream): string {
  return `${module}.${name}`;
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
  const name = `${PROBE}${card.line}`;
  const text = sectionAlias(card.statement, name, card.name, sections.get(card) ?? []);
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
