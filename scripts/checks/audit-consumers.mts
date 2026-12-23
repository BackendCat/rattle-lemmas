/**
 * Checks from the outside what the index promises: every public import, and every import,
 * example and application that the installed package prints. Each file is a module of its own
 * that sees only what a user would see.
 * @module
 */

import { execFileSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type Family, isFamily, Kind, type Lemma, type Upstream } from '../../cli/catalog/card.mts';
import { readIndex } from '../../cli/catalog/read-index.mts';
import { tokens } from '../../cli/catalog/syntax.mts';
import { CHECKOUT } from '../../cli/paths.mts';
import { prepareSpecs } from '../../cli/setup/specs.mts';
import { createResolver } from '../../cli/show/resolve.mts';
import type { Guide } from '../../cli/show/show.mts';
import { aliasFile, PROBE, sectionAlias } from '../index/consumer-files.mts';
import { type Inventory, indexUpstream, type Project } from '../index/index-upstream.mts';
import {
  ANTT,
  isAccepted,
  isSound,
  REPORT_BUFFER,
  type Report,
  type ReportModule,
  runReport,
  Verdict,
} from '../shared/antt.mts';
import type { Section } from '../shared/declarations.mts';
import { Check, record } from '../shared/results.mts';
import { checkDeclaration, checkShown, type Snippet, SnippetKind, snippets } from './installed.mts';

const Axiom = { EXCLUDED_MIDDLE: 'Prim.Axiom.lem', CHOICE: 'Prim.Axiom.ac' } as const;
const CLASSICAL: string[] = Object.values(Axiom);

/**
 * AnTT reports "`name` is not in scope" for these private abbreviations.
 * Check the alias outside all sections in a copy of the defining file.
 * auditInstalled still checks each public import separately.
 */
const PRIVATE_SUPPORT = new Map([
  ['native.Rat.Floor.quotient-Same', 'quotient'],
  ['native.Rat.Universal.extend_respects', 'value'],
  ['Rattle.core.specs.Lemmas.Written.Clauses.asking_only', 'Precondition'],
  ['Rattle.core.specs.Lemmas.Written.Clauses.asking_no_more', 'Precondition'],
  ['Rattle.core.specs.Lemmas.Written.Clauses.asking_at_most', 'Precondition'],
  ['Rattle.core.specs.Lemmas.Written.Clauses.asking_fallibly', 'Precondition'],
  ['solver.Numbers.Q.cast-of_int', 'int'],
  ['std.Nat.mod_helper-le', 'mod_helper'],
  ['std.Torus.windings_of_diagonal', 'one'],
  ['std.Torus.windings_of_back', 'two'],
  ['Rattle.core.specs.Lemmas.Numbers.Floats.cast_below', 'limit'],
  ['Rattle.core.specs.Lemmas.Numbers.Floats.floor_below', 'limit'],
  ['Rattle.core.specs.Lemmas.Numbers.Integers.Bits.highest_place', 'IsHighest'],
  ['Rattle.core.specs.Lemmas.Numbers.Integers.Signed.power_is', 'IsOdd'],
  ['Rattle.core.specs.Traits.Iterator.Drained.drains_take_while', 'items'],
  ['Rattle.core.specs.Lemmas.Steps.ByHand.asking_only', 'never_panicking'],
  ['Rattle.core.specs.Lemmas.Unsafe.Allocator.Numbers.all_ones', 'word_of'],
  ['Rattle.core.specs.Lemmas.Unsafe.Allocator.Numbers.half_of_all_ones', 'word_of'],
  ['reals.Solver.Order.mul_mono', '𝟘'],
  ['reals.Solver.Order.mul_mono₂', '𝟘'],
  ['reals.Solver.Order.≤_of_squares', '𝟘'],
  ['reals.Solver.Order.abs_nonneg', '𝟘'],
  ['reals.Solver.Order.abs_of_nonneg', '𝟘'],
  ['reals.Solver.Order.abs_of_nonpos', '𝟘'],
  ['reals.Solver.Order.≤-abs', 'abs'],
  ['reals.Solver.Order.neg-≤-abs', 'abs'],
  ['reals.Solver.Order.abs-≤', 'abs'],
  ['reals.Solver.Order.abs-neg', 'abs'],
  ['reals.Solver.Order.abs-add', 'abs'],
  ['reals.Solver.Order.abs-square', 'abs'],
  ['reals.Solver.Order.abs-mul', 'abs'],
  ['solver.Inverse.value-integer_inverse', 'φ'],
  ['solver.Inverse.value-natural_inverse', 'ψ'],
]);

/** The statements to check, each with the sections whose notation it needs. */
type Probes = Map<Upstream, Section[]>;

/** Checks the lemmas with module parameters, and returns those that fail. */
export function auditParameterized(inventory: Inventory): Upstream[] {
  const cards = inventory.cards.filter((card) => card.moduleParameters);
  return checkProbes(inventory, probesOf(inventory, cards)).failed;
}

/** Checks every importable lemma and the reviewed families, and returns those that fail. */
export function auditPublished(inventory: Inventory, families: Family[]): Upstream[] {
  const declarations = inventory.cards.filter((card) => card.kind === Kind.RATTLE && !card.notice);
  const probes = probesOf(inventory, declarations);
  if (declarations.filter(needsPrivateSupport).length !== PRIVATE_SUPPORT.size) {
    throw new Error('Stale private statement support');
  }

  // A family whose lemma has module parameters is checked under its own id as well.
  const targets = new Map(declarations.map((card) => [card.id, card]));
  for (const family of families) {
    if (family.kind !== Kind.RATTLE) continue;
    const target = targets.get(family.declaration);
    if (target?.moduleParameters) {
      probes.set({ ...target, id: family.id }, probes.get(target)!);
    }
  }

  const { checked, failed } = checkProbes(inventory, probes);
  if (failed.length === 0) {
    record(Check.STATEMENTS, {
      total: declarations.length,
      passed: declarations.filter((card) => checked.has(card)).length,
      note: `${PRIVATE_SUPPORT.size} checked in defining scope`,
    });
  }

  return failed;
}

function probesOf({ sections }: Inventory, cards: Upstream[]): Probes {
  return new Map(cards.map((card) => [card, sections.get(card) ?? []]));
}

function needsPrivateSupport(card: Upstream): boolean {
  return PRIVATE_SUPPORT.has(card.id);
}

/** Checks each printed statement against its public name. */
function checkProbes(inventory: Inventory, probes: Probes) {
  if (probes.size === 0) throw new Error('No public imports found');

  const { projects } = inventory;
  const inPlace = [...probes.keys()].filter(needsPrivateSupport);
  const directory = mkdtempSync(join(tmpdir(), 'lemma-consumers-'));
  try {
    mountConsumers(directory, projects);
    const files = writeConsumers(directory, probes);
    const { report, status, stderr } = runReport(directory, '--declared', '--no-cache');
    requireClassical(report);
    checkInPlace(directory, inventory, inPlace);

    const broken = brokenModules(report);
    const failed = failedCards(files, report, broken, projects);
    const isClean = status === 0 && isAccepted(report.verdict) && broken.size === 0;
    if (failed.length === 0 && !isClean) {
      throw new Error(`Consumer project failed: ${report.verdict} ${stderr}`);
    }

    console.log(
      `${files.size + inPlace.length} consumer aliases, ${failed.length} unavailable, assumptions:`,
      report.trust.assumed,
    );
    return { checked: new Set([...inPlace, ...files.values()]), failed };
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

/**
 * Checks the import of each lemma alone. Returns those that a consumer cannot import, each
 * with the modules that its own dependencies miss.
 */
export function auditImports({ projects }: Inventory, cards: Upstream[]): Map<Upstream, string[]> {
  const directory = mkdtempSync(join(tmpdir(), 'lemma-imports-'));
  try {
    mountConsumers(directory, projects);
    const files = writeModules(directory, cards, (card, name) => {
      const text = card.importFile ?? (card.imports ?? []).join('\n');
      return text.replace(/^mod Consumer /m, `mod ${name} `);
    });
    const { report } = runReport(directory, '--no-cache');
    requireClassical(report);

    const broken = brokenModules(report);
    const refused = [...files].filter(([name]) => broken.has(`Audit.${name}`));
    return new Map(refused.map(([name, card]) => [card, missingModules(report, `Audit.${name}`)]));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

/** The modules that a module or one of its dependencies imports in vain. */
function missingModules({ modules }: Report, start: string): string[] {
  const byName = new Map(modules.map((module) => [module.name, module]));
  const missing = new Set<string>();
  const reached = new Set([start]);
  for (const name of reached) {
    const module = byName.get(name);
    for (const { errors } of module?.declaration_reports ?? []) {
      for (const { import_refused: refused } of errors) {
        if (refused) {
          missing.add(`${refused.module}.${refused.name}`);
        }
      }
    }
    for (const next of module?.leads_to ?? []) {
      reached.add(next);
    }
  }
  if (missing.size === 0) throw new Error(`Review the refused import in ${start}`);
  return [...missing].sort();
}

function mountConsumers(directory: string, projects: Project[]) {
  const specs = join(directory, 'Rattle');
  const project = prepareSpecs(specs, CHECKOUT);
  const mounts: Record<string, string> = { ...project.mounts, Rattle: specs };
  for (const mounted of projects) {
    mounts[mounted.name] = join(CHECKOUT, sourceRoot(mounted));
  }

  // Classical reals use excluded middle and choice. This allowance is confined
  // to the import audit and never applies to registry proofs or answers.
  const config = { ...project, name: 'Audit', mounts, axioms: CLASSICAL };
  writeFileSync(join(directory, 'antt-project.json'), JSON.stringify(config));
}

/** The directory of a project in the checkout. */
export function sourceRoot({ name, mounts }: Project): string {
  const root = mounts?.[name];
  if (!root) throw new Error(`Missing source root of ${name}`);
  return root;
}

/** Writes one module per lemma, except for those checked in place, and returns them by name. */
function writeConsumers(directory: string, probes: Probes): Map<string, Upstream> {
  const cards = [...probes.keys()].filter((card) => !needsPrivateSupport(card));
  return writeModules(directory, cards, (card, name) => aliasFile(card, probes.get(card)!, name));
}

function writeModules(
  directory: string,
  cards: Upstream[],
  fileOf: (card: Upstream, name: string) => string,
): Map<string, Upstream> {
  const files = new Map<string, Upstream>();
  mkdirSync(join(directory, 'src'));
  for (const card of cards) {
    const name = `C${files.size}`;
    writeFileSync(join(directory, 'src', `${name}.antt`), `${fileOf(card, name)}\n`);
    files.set(name, card);
  }

  const root = [...files.keys()].map((name) => `pub mod ${name}\n`).join('');
  writeFileSync(join(directory, 'src/Lib.antt'), root);
  return files;
}

function requireClassical({ trust }: Report) {
  const isUnexpected = trust.assumed.some((axiom) => !CLASSICAL.includes(axiom));
  if (isUnexpected || trust.on_trust_by_module.length > 0) {
    throw new Error('Unexpected trust in consumer audit');
  }
}

/**
 * Keep private siblings, parameterized headers and relative references in
 * their original scope. Only write to independent copies in the audit tree.
 */
function checkInPlace(directory: string, { projects, sections }: Inventory, cards: Upstream[]) {
  const cardsByFile = new Map<string, Upstream[]>();
  for (const card of cards) {
    const file = copiedFile(card, directory, projects);
    cardsByFile.set(file, [...(cardsByFile.get(file) ?? []), card]);
  }
  for (const [file, group] of cardsByFile) {
    requireAdmitted(file, appendAliases(file, group, sections));
  }
}

/** The copy of the file that declares a card. Copies its whole project on first use. */
function copiedFile(card: Upstream, directory: string, projects: Project[]): string {
  const project = projectOf(card, projects);
  if (!project) {
    return join(directory, 'Rattle/src', card.path.slice('rattle/library/'.length));
  }

  const copy = join(directory, project.name);
  if (!existsSync(copy)) {
    copyProject(project, copy);
  }

  return join(copy, card.path.slice(sourceRoot(project).length));
}

/** The nested project of a card. The specs of the Rattle crates belong to none. */
function projectOf(card: Upstream, projects: Project[]): Project | undefined {
  const [mount] = Object.keys(card.mount ?? {});
  return projects.find((project) => project.name === mount);
}

function copyProject(project: Project, copy: string) {
  const source = join(CHECKOUT, sourceRoot(project), 'src');
  cpSync(source, join(copy, 'src'), { recursive: true, dereference: true });

  const mounts: Record<string, string> = {};
  for (const [name, path] of Object.entries(project.mounts ?? {})) {
    if (name !== project.name) {
      mounts[name] = join(CHECKOUT, path);
    }
  }
  writeFileSync(join(copy, 'antt-project.json'), JSON.stringify({ ...project, mounts }));
}

/** Returns the names of the aliases. */
function appendAliases(file: string, cards: Upstream[], sections: Inventory['sections']): string[] {
  const source = readFileSync(file, 'utf8');
  const aliases = cards.map((card, index) => {
    const missing = PRIVATE_SUPPORT.get(card.id);
    const isCurrent =
      missing && tokens(card.statement).includes(missing) && source.includes(`abbrev ${missing} :`);
    if (!isCurrent) throw new Error(`Review private support for ${card.id}`);

    console.log(card.id, `\`${missing}\` is not in scope. Checking in a copy of ${card.module}`);
    return sectionAlias(card.statement, `${PROBE}${index}`, card.name, sections.get(card) ?? []);
  });

  // Replace the entry itself even if a recursive project copy preserved
  // a symlink to a third-party source.
  writeFileSync(`${file}.probe`, `${source}\n${aliases.join('\n')}`, { flag: 'wx' });
  renameSync(`${file}.probe`, file);
  return cards.map((_, index) => `${PROBE}${index}`);
}

/** The report on a single file, which lists its declarations. */
interface FileReport {
  verdict: string;
  trust: { assumed: string[]; on_trust: string[] };
  declarations: FileDeclaration[];
}

interface FileDeclaration {
  name: string;
  kernel_checked: boolean;
  status: string;
  assumed: boolean;
}

function requireAdmitted(file: string, names: string[]) {
  const output = execFileSync(ANTT, ['report', '--no-cache', file], {
    encoding: 'utf8',
    maxBuffer: REPORT_BUFFER,
  });
  const { verdict, trust, declarations }: FileReport = JSON.parse(output);
  const admitted = new Set(declarations.filter(isAdmitted).map(({ name }) => name));
  const areAdmitted = names.every((name) => admitted.has(name));
  const needsTrust = trust.assumed.length > 0 || trust.on_trust.length > 0;
  if (verdict !== Verdict.ACCEPTED || needsTrust || !areAdmitted) {
    throw new Error(`Unverified aliases in ${file}`);
  }
}

function isAdmitted({ kernel_checked, status, assumed }: FileDeclaration): boolean {
  return kernel_checked && status === 'admitted' && !assumed;
}

/**
 * AnTT can admit a probe while a transitive dependency has errors.
 * Exclude the entire affected set, then CI rechecks the filtered project.
 */
function brokenModules({ modules }: Report): Set<string> {
  const known = new Set(modules.map((module) => module.name));
  const broken = new Set(modules.filter((module) => !isSound(module)).map(({ name }) => name));
  const isAffected = ({ name, leads_to }: ReportModule) =>
    !broken.has(name) && leads_to.some((next) => broken.has(next) || !known.has(next));

  while (true) {
    const affected = modules.filter(isAffected);
    if (affected.length === 0) return broken;
    for (const { name } of affected) {
      broken.add(name);
    }
  }
}

function failedCards(
  files: Map<string, Upstream>,
  report: Report,
  broken: Set<string>,
  projects: Project[],
): Upstream[] {
  const modules = new Map(report.modules.map((module) => [module.name, module]));
  const failed: Upstream[] = [];
  for (const [file, card] of files) {
    const name = `Audit.${file}`;
    const module = modules.get(name);
    if (!module) throw new Error(`Missing consumer module for ${card.id}`);

    const allowed = projectOf(card, projects)?.axioms ?? [];
    if (module.rests_on?.some((axiom) => !allowed.includes(axiom))) {
      throw new Error(`Unexpected assumption for ${card.id}: ${module.rests_on.join(', ')}`);
    }
    if (broken.has(name) || !report.declared[name]?.includes(PROBE)) {
      failed.push(card);
    }
  }

  return failed;
}

/** Checks the output of the installed `show` in the very projects that it suggests. */
export function auditInstalled(directory: string, guides: Map<string, Guide>) {
  const inventory = indexUpstream();
  for (const card of inventory.cards) {
    if (card.kind === Kind.RATTLE) {
      checkShown(card, guideFor(card, guides));
    }
  }

  const cards = readIndex();
  const failed = auditPublished(inventory, cards.filter(isFamily));
  if (failed.length > 0) {
    throw new Error(`Unusable public imports: ${failed.map((card) => card.id).join(', ')}`);
  }

  const passed: Record<SnippetKind, number> = {
    [SnippetKind.IMPORTS]: 0,
    [SnippetKind.EXAMPLES]: 0,
    [SnippetKind.FAMILY_APPLICATIONS]: 0,
  };
  const totals = { ...passed };
  const resolve = createResolver(cards);
  // The settings as text, because lemmas with equal settings share one project.
  const snippetsBySettings = new Map<string, Snippet[]>();
  for (const card of cards) {
    const guide = guideFor(card, guides);
    const settings = JSON.stringify({ ...guide.project, name: 'Audit' });
    const printed = snippets(resolve(card), guide);
    for (const { kind } of printed) {
      totals[kind]++;
    }
    snippetsBySettings.set(settings, [...(snippetsBySettings.get(settings) ?? []), ...printed]);
  }
  for (const [settings, group] of snippetsBySettings) {
    if (group.length > 0) {
      auditProject(directory, settings, group);
    }
    for (const { kind } of group) {
      passed[kind]++;
    }
  }

  for (const kind of Object.values(SnippetKind)) {
    record(kind, { total: totals[kind], passed: passed[kind] });
  }

  const parameterized = cards.filter((card) => guideFor(card, guides).importFile).length;
  console.log(
    `Installed consumers: ${totals[SnippetKind.IMPORTS]} imports including ${parameterized} parameterized, ` +
      `${totals[SnippetKind.EXAMPLES]} examples, ` +
      `${totals[SnippetKind.FAMILY_APPLICATIONS]} family applications`,
  );
}

function guideFor(card: Lemma, guides: Map<string, Guide>): Guide {
  const guide = guides.get(card.id);
  if (!guide) throw new Error(`Missing guide for ${card.id}`);
  return guide;
}

/** A module per pasted snippet prevents accidental imports from a neighbour. */
function auditProject(directory: string, settings: string, group: Snippet[]) {
  const cwd = mkdtempSync(join(directory, 'audit-'));
  for (const path of ['node_modules', 'rattle']) {
    symlinkSync(join(directory, path), join(cwd, path), 'dir');
  }
  writeFileSync(join(cwd, 'antt-project.json'), settings);
  mkdirSync(join(cwd, 'src'));
  for (const [index, { text }] of group.entries()) {
    // Only rename the module to keep files separate in this batch.
    const file = text.replace(/^mod Consumer /m, `mod C${index} `);
    writeFileSync(join(cwd, `src/C${index}.antt`), `${file}\n`);
  }
  const root = group.map((_, index) => `pub mod C${index}\n`).join('');
  writeFileSync(join(cwd, 'src/Lib.antt'), root);

  const { report, status, stderr } = runReport(cwd, '--declared', '--no-cache');
  const snippetOf = new Map(group.map((snippet, index) => [`Audit.C${index}`, snippet]));
  const unsound = report.modules.filter((module) => !isSound(module));
  if (
    status !== 0 ||
    unsound.length > 0 ||
    !isAccepted(report.verdict) ||
    report.trust.on_trust_by_module.length > 0 ||
    report.trust.assumed.some((axiom) => axiom !== Axiom.EXCLUDED_MIDDLE)
  ) {
    const names = unsound.map(({ name }) => snippetOf.get(name)?.id ?? name);
    throw new Error(`Failed installed project ${settings}: ${names.join(', ')}${stderr}`);
  }

  const checked = new Set(report.modules.map((module) => module.name));
  for (const [module, snippet] of snippetOf) {
    if (!checked.has(module)) {
      throw new Error(`Unchecked import or example ${snippet.id}`);
    }
    checkDeclaration(snippet, report.declared[module]);
  }
}
