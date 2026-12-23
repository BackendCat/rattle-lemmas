/**
 * Compares the index with what the pinned AnTT compiler reports: which lemmas can be
 * imported, by which path, and which definitions their statements use.
 * @module
 */

import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  applicationsOf,
  isUpstream,
  Kind,
  type Registry,
  type Upstream,
  usesOf,
} from '../../cli/catalog/card.mts';
import { readIndex } from '../../cli/catalog/read-index.mts';
import { lastComponent } from '../../cli/catalog/syntax.mts';
import { CHECKOUT, ROOT } from '../../cli/paths.mts';
import { QueryMode } from '../../cli/query/query.mts';
import type { SearchReply } from '../../cli/search/reply.mts';
import { prepareSpecs } from '../../cli/setup/specs.mts';
import { createShow } from '../../cli/show/show.mts';
import { ANTT } from '../shared/antt.mts';
import { plainName } from '../shared/declarations.mts';
import { Check, record } from '../shared/results.mts';
import type { Inventory } from './index-upstream.mts';
import { statementReferences, type Token } from './references.mts';

/** Every definition of the generated Prelude stays an alias, used or not. */
export const PRELUDE = 'RattleGenerated.Prelude.';

const SPECS_ROOT = 'Rattle';
const OUTPUT_LIMIT = 256 << 20;
const TYPE_LIMIT = '4096';
const FILES_PER_PRINT = 32;

interface Module {
  name: string;
  file: string;
  verdict: string;
  leads_to: string[];
}

interface Binding {
  name: string;
  spelling: string;
  pub: boolean;
  module: boolean;
}

/** The output of `antt report`. */
interface Report {
  modules: Module[];
  cache_write_failure: unknown;
}

/** One line of the `antt print` output. */
interface PrintedModule {
  module: string;
  names: Binding[];
}

/** What one run of the compiler found. */
interface Inspection {
  cacheDirectory: string;
  projectDirectories: Map<string, string>;
  modules: Map<string, Module>;

  /** The module of each source file, by real path. */
  owners: Map<string, string>;

  /** The public names of each module. */
  bindings: Map<string, Binding[]>;
}

/**
 * Records the compiler's names on the cards and its re-exports in the inventory, then checks
 * the written index against both. Reviewed cards and the discovery ledger retain their
 * original signatures.
 *
 * @param write - writes the index. The check that follows still needs the compiler's
 *   temporary files.
 * @returns the definition behind each public name.
 */
export function resolveReferences(
  inventory: Inventory,
  registry: Registry[],
  write: () => void,
): Map<string, string> {
  const directory = mkdtempSync(join(tmpdir(), 'lemma-compiler-'));
  try {
    const compiler = inspect(directory, inventory.projects);
    const exports = publicNames(compiler);
    const references = recordUses(compiler, [...inventory.cards, ...registry]);
    for (const [path, origin] of exports) {
      if (path !== origin) inventory.reexports[plainName(path)] = plainName(origin);
    }

    write();
    checkIndex(compiler, exports, references);
    return exports;
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

function inspect(directory: string, projects: Inventory['projects']): Inspection {
  const specs = join(directory, SPECS_ROOT);
  prepareSpecs(specs, CHECKOUT);
  const projectDirectories = new Map(
    projects.map(({ name, mounts }) => [name, join(CHECKOUT, mounts[name])]),
  );
  projectDirectories.set(SPECS_ROOT, specs);
  projectDirectories.set('RattleGenerated', join(CHECKOUT, 'rattle/logic/generated'));
  projectDirectories.set('rattle_lemmas', ROOT);

  const cacheDirectory = join(directory, 'cache');
  const { modules, owners } = reportModules(projectDirectories, cacheDirectory);
  const bindings = readBindings(modules, cacheDirectory);
  return { cacheDirectory, projectDirectories, modules, owners, bindings };
}

function processOptions(cacheDirectory: string) {
  const env = { ...process.env, ANTT_CACHE_DIR: cacheDirectory };
  return { encoding: 'utf8' as const, maxBuffer: OUTPUT_LIMIT, env };
}

function reportModules(
  projectDirectories: Inspection['projectDirectories'],
  cacheDirectory: string,
) {
  const owners = new Map<string, string>();
  const modules = new Map<string, Module>();
  for (const [name, cwd] of projectDirectories) {
    const reported = spawnSync(ANTT, ['report', 'src'], { ...processOptions(cacheDirectory), cwd });
    if (reported.error) throw reported.error;

    // The standalone specs mount lacks some generated crate types. A refused
    // body has no usable exports, but its child modules can still be public.
    const isRefusedSpecs = name === SPECS_ROOT && reported.status === 1;
    if (reported.status !== 0 && !isRefusedSpecs) {
      throw new Error(`Cannot inspect ${name}: ${reported.stderr}`);
    }

    const report: Report = JSON.parse(reported.stdout);
    assert.ok(!report.cache_write_failure, `Incomplete compiler cache for ${name}`);
    for (const module of report.modules) {
      if (module.file) owners.set(realpathSync(module.file), module.name);
      const isOwn = module.name === name || module.name.startsWith(`${name}.`);
      if (isOwn) modules.set(module.name, module);
    }
    assert.ok(modules.has(name), name);
  }
  return { modules, owners };
}

// Read only artifacts produced by this run. The names table already
// resolves wildcards, relative imports, renames and re-export chains.
function readBindings(
  modules: Inspection['modules'],
  cacheDirectory: string,
): Inspection['bindings'] {
  const bindings = new Map<string, Binding[]>();
  const files = readdirSync(cacheDirectory, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.oantt') && !file.endsWith('.decls.oantt'))
    .map((file) => join(cacheDirectory, file));
  for (let start = 0; start < files.length; start += FILES_PER_PRINT) {
    const batch = files.slice(start, start + FILES_PER_PRINT);
    const output = execFileSync(
      ANTT,
      ['print', '--json', ...batch],
      processOptions(cacheDirectory),
    );
    for (const line of output.trim().split('\n')) {
      const { module, names }: PrintedModule = JSON.parse(line);
      if (!modules.has(module)) continue;
      const exported = names.filter((binding) => binding.pub);
      bindings.set(module, exported);
    }
  }

  for (const { name, verdict } of modules.values()) {
    if (!bindings.has(name)) {
      assert.equal(verdict, 'rejected:user', `Missing exports for ${name}`);
    }
  }
  return bindings;
}

function sourceFile({ modules }: Inspection, module: string): string {
  const file = modules.get(module)?.file;
  assert.ok(file, `Missing module ${module}`);
  return file;
}

function readTokens(compiler: Inspection, module: string): Token[] {
  const file = sourceFile(compiler, module);
  const output = execFileSync(ANTT, ['tokens', '--type-limit', TYPE_LIMIT, file], {
    ...processOptions(compiler.cacheDirectory),
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const { tokens }: { tokens: Token[] } = JSON.parse(output);
  return tokens.filter(({ token }) => token.kind !== 'comment');
}

// A module's child declarations are separate from its exported bindings.
// Walk outwards from projects (including the prepared specs mount), never
// from declarations marked public by the index.
function publicNames(compiler: Inspection): Map<string, string> {
  const { projectDirectories, modules, bindings } = compiler;
  const parents = new Set(
    [...modules.keys()].map((module) => module.slice(0, module.lastIndexOf('.'))),
  );
  const children = new Map<string, string[]>();
  const paths = new Map([...projectDirectories.keys()].map((name) => [name, name]));
  const names = new Map<string, string>();

  for (const [path, module] of paths) {
    if (parents.has(module) && !children.has(module)) {
      children.set(module, publicChildren(readTokens(compiler, module)));
    }
    for (const child of children.get(module) ?? []) {
      paths.set(`${path}.${child}`, `${module}.${child}`);
    }

    for (const binding of bindings.get(module) ?? []) {
      const target = binding.module ? paths : names;
      target.set(`${path}.${binding.spelling}`, binding.name);
    }
  }
  console.log('AnTT exports:', names.size, 'names through', paths.size, 'module paths');
  return names;
}

function publicChildren(tokens: Token[]): string[] {
  return tokens
    .filter(
      ({ token }, index) =>
        token.kind === 'module' &&
        tokens[index - 1]?.token.text === 'mod' &&
        tokens[index - 2]?.token.text === 'pub',
    )
    .map(({ token }) => token.text);
}

// Returns the names in the statement of each card that has a public import.
function recordUses(compiler: Inspection, cards: (Registry | Upstream)[]) {
  const byModule = new Map<string, (Registry | Upstream)[]>();
  for (const card of cards) {
    if (!card.imports) continue;
    const neighbours = byModule.get(card.module) ?? [];
    neighbours.push(card);
    byModule.set(card.module, neighbours);
  }

  const context = { owners: compiler.owners, linesByFile: new Map(), sites: new Map() };
  const references = new Map<string, string[]>();
  for (const [module, listed] of byModule) {
    const file = sourceFile(compiler, module);
    const names = statementReferences(context, file, listed, readTokens(compiler, module));
    for (const card of listed) {
      const uses = names.get(card.id)!;
      references.set(card.id, uses);
      card.uses = [...uses];
    }
  }
  return references;
}

function checkIndex(
  compiler: Inspection,
  exports: Map<string, string>,
  references: Map<string, string[]>,
) {
  const origins = new Set(exports.values());
  const cards = readIndex();
  const show = createShow(cards);
  const declarations = cards.filter((card) => isUpstream(card) || card.kind === Kind.RATTLE_LEMMAS);
  let passed = 0;
  let resolved = 0;

  for (const card of declarations) {
    const guide = show(card.id)!;
    const origin = `${card.module}.${card.name}`;
    const isExported = origins.has(origin);
    const isRefused = !card.imports && card.notice !== undefined;
    if (isRefused) assert.ok(isExported, card.id);
    if (isExported && !card.imports && !isRefused) requireShadowingSite(compiler, card);

    const isVisible = isExported && card.imports !== undefined;
    const publicKind = card.kind === Kind.RATTLE_LEMMAS ? card.kind : Kind.RATTLE;
    assert.equal(guide.kind, isVisible ? publicKind : Kind.RATTLE_PRIVATE, card.id);
    assert.equal(guide.imports.length > 0, isVisible, card.id);
    if (isVisible) {
      assert.deepEqual(guide.uses, references.get(card.id), card.id);
      resolved++;
    }

    if (card.publicRoute) {
      const { module, name } = card.publicRoute;
      assert.equal(exports.get(`${module}.${name}`), origin, card.id);
      assert.equal(guide.imports.length, 1, card.id);
      const [line] = guide.imports;
      assert.ok(line.startsWith(`from ${module} `) && line.endsWith(` use ${name}`), card.id);
    }
    passed++;
  }
  record(Check.VISIBILITY, { total: declarations.length, passed });
  record(Check.REFERENCES, { total: references.size, passed: resolved });
}

// A local helper may shadow a public definition of the same name.
// Require a distinct public declaration site in the compiler tokens.
function requireShadowingSite(compiler: Inspection, card: Registry | Upstream) {
  const tokens = readTokens(compiler, card.module);
  const sites = tokens.filter(
    ({ token }, index) =>
      token.kind === 'definition' &&
      token.text === card.name &&
      tokens[index - 1]?.token.text === 'pub',
  );
  assert.ok(
    sites.length > 0 && sites.every((site) => site.line !== card.line),
    `Missing public route for ${card.id}`,
  );
}

/** The public names of Rattle that stand for none of the cards, by module. */
export function namesWithoutCard(
  bindings: Map<string, string>,
  cards: Upstream[],
): Record<string, string[]> {
  const listed = new Set(cards.map(originOf));
  const names: Record<string, string[]> = {};
  for (const [path, origin] of bindings) {
    if (!isRattleName(path) || listed.has(origin)) continue;
    const module = moduleOf(path);
    names[module] = [...(names[module] ?? []), lastComponent(path)];
  }
  return names;
}

/**
 * Asks the search for every public name of Rattle that AnTT reports. The answer is the lemma,
 * a statement that uses the definition, or a message that names the module.
 */
export function checkNames(bindings: Map<string, string>, answer: (name: string) => SearchReply) {
  const listed = new Set(
    readIndex()
      .filter((card) => isUpstream(card))
      .map(originOf),
  );
  const paths = [...bindings].filter(([path]) => isRattleName(path));
  const unanswered = paths.filter(([path, origin]) => {
    const { results, readAs, message = '' } = answer(path);
    if (listed.has(origin)) return results[0]?.id !== origin;
    const hasUsers = readAs === QueryMode.USES && results.length > 0;
    return !hasUsers && !message.includes(` from ${moduleOf(path)}, `);
  });
  assert.deepEqual(unanswered, []);
  record(Check.NAMES, { total: paths.length, passed: paths.length - unanswered.length });
}

function originOf({ module, name }: Upstream): string {
  return `${module}.${name}`;
}

function moduleOf(path: string): string {
  return path.slice(0, -lastComponent(path).length - 1);
}

/** Leaves out this library and the entry that AnTT adds to a module for its generated code. */
function isRattleName(path: string): boolean {
  return !path.startsWith('rattle_lemmas.') && !path.endsWith('.module.@generated');
}

/**
 * Compares the file supplied to CI, before regeneration can repair it.
 * Derives both the target and the set of required aliases from AnTT.
 */
export function checkAliases(bindings: Map<string, string>, aliases: Record<string, string>) {
  const origins = new Map<string, string>();
  for (const [name, target] of bindings) origins.set(plainName(name), plainName(target));
  assert.equal(origins.get(`${PRELUDE}length`), 'native.List.length');

  const cards = readIndex().flatMap((card) => [card, ...applicationsOf(card)]);
  const used = new Set(cards.flatMap(usesOf).map((name) => origins.get(name) ?? name));
  let total = 0;
  for (const [name, target] of origins) {
    const isRequired = used.has(target) || name.startsWith(PRELUDE) || Object.hasOwn(aliases, name);
    if (name === target || !isRequired) continue;

    assert.equal(aliases[name], target, name);
    total++;
  }
  record(Check.ALIASES, { total, passed: total });
}
