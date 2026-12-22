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
} from '../../cli/catalog/card.mts';
import { readIndex } from '../../cli/catalog/read-index.mts';
import { CHECKOUT, ROOT } from '../../cli/paths.mts';
import { prepareSpecs } from '../../cli/setup/specs.mts';
import { createShow } from '../../cli/show/show.mts';
import { record } from '../checks/results.mts';
import type { indexUpstream } from './index-upstream.mts';
import { statementReferences, type Token } from './references.mts';

type Inventory = ReturnType<typeof indexUpstream>;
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

function inspect(directory: string, projects: Inventory['projects']) {
  const specs = join(directory, 'Rattle');
  prepareSpecs(specs, CHECKOUT);
  const roots = new Map(projects.map((p) => [p.name, join(CHECKOUT, p.mounts![p.name])]));
  roots.set('Rattle', specs);
  roots.set('RattleGenerated', join(CHECKOUT, 'rattle/logic/generated'));
  roots.set('rattle_lemmas', ROOT);
  const cache = join(directory, 'cache');
  const bin = join(CHECKOUT, 'antt/target/release/antt');
  const options = {
    encoding: 'utf8' as const,
    maxBuffer: 256 << 20,
    env: { ...process.env, ANTT_CACHE_DIR: cache },
  };
  const owners = new Map<string, string>();
  const modules = new Map<string, Module>();
  for (const [name, cwd] of roots) {
    const run = spawnSync(bin, ['report', 'src'], { ...options, cwd });
    // The standalone specs mount lacks some generated crate types. A refused
    // body has no usable exports, but its child modules can still be public.
    if (run.error || (run.status !== 0 && !(name === 'Rattle' && run.status === 1))) {
      throw run.error ?? new Error(`Cannot inspect ${name}: ${run.stderr}`);
    }
    const report: { modules: Module[]; cache_write_failure: unknown } = JSON.parse(run.stdout);
    assert.ok(!report.cache_write_failure, `Incomplete compiler cache for ${name}`);
    for (const mod of report.modules) {
      if (mod.file) owners.set(realpathSync(mod.file), mod.name);
      if (mod.name === name || mod.name.startsWith(`${name}.`)) modules.set(mod.name, mod);
    }
    assert.ok(modules.has(name), name);
  }

  // Read only artifacts produced by this run. The names table already
  // resolves wildcards, relative imports, renames and re-export chains.
  const bindings = new Map<string, Binding[]>();
  const files = readdirSync(cache, { recursive: true, encoding: 'utf8' }).filter(
    (f) => f.endsWith('.oantt') && !f.endsWith('.decls.oantt'),
  );
  for (let i = 0; i < files.length; i += 32) {
    const paths = files.slice(i, i + 32).map((file) => join(cache, file));
    const text = execFileSync(bin, ['print', '--json', ...paths], options);
    for (const line of text.trim().split('\n')) {
      const row: { module: string; names: Binding[] } = JSON.parse(line);
      if (modules.has(row.module)) {
        bindings.set(
          row.module,
          row.names.filter((n) => n.pub),
        );
      }
    }
  }
  for (const mod of modules.values()) {
    if (!bindings.has(mod.name)) {
      assert.equal(mod.verdict, 'rejected:user', `Missing exports for ${mod.name}`);
    }
  }

  function tokens(name: string): Token[] {
    const file = modules.get(name)?.file;
    assert.ok(file, `Missing module ${name}`);
    const output = execFileSync(bin, ['tokens', '--type-limit', '4096', file], {
      ...options,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return JSON.parse(output).tokens.filter((t: Token) => t.token.kind !== 'comment');
  }
  return { roots, modules, bindings, tokens, owners };
}

type Inspection = ReturnType<typeof inspect>;

// A module's child declarations are separate from its exported bindings.
// Walk outwards from projects (including the prepared specs mount), never
// from declarations marked public by the index.
function publicNames({ roots, modules, bindings, tokens }: Inspection) {
  const parents = new Set([...modules.keys()].map((m) => m.slice(0, m.lastIndexOf('.'))));
  const children = new Map<string, string[]>();
  const paths = new Map([...roots.keys()].map((name) => [name, name]));
  const names = new Map<string, string>();
  for (const [path, module] of paths) {
    if (parents.has(module) && !children.has(module)) {
      const header = tokens(module);
      const exported = header.filter(
        ({ token }, i) =>
          token.kind === 'module' &&
          header[i - 1]?.token.text === 'mod' &&
          header[i - 2]?.token.text === 'pub',
      );
      children.set(
        module,
        exported.map((t) => t.token.text),
      );
    }
    for (const child of children.get(module) ?? []) {
      paths.set(`${path}.${child}`, `${module}.${child}`);
    }
    for (const binding of bindings.get(module) ?? []) {
      const spelling = `${path}.${binding.spelling}`;
      if (binding.module) {
        paths.set(spelling, binding.name);
      } else {
        names.set(spelling, binding.name);
      }
    }
  }
  console.log('AnTT exports:', names.size, 'names through', paths.size, 'module paths');
  return names;
}

function checkIndex(
  compiler: Inspection,
  exports: Map<string, string>,
  references: Map<string, string[]>,
) {
  const origins = new Set(exports.values());
  const cards = readIndex();
  const show = createShow(cards);
  const declarations = cards.filter((c) => isUpstream(c) || c.kind === Kind.RATTLE_LEMMAS);
  let passed = 0;
  let resolved = 0;
  for (const card of declarations) {
    const item = show(card.id)!;
    const origin = `${card.module}.${card.name}`;
    let visible = origins.has(origin);
    if (visible && !card.imports) {
      // A local helper may shadow a public definition of the same name.
      // Require a distinct public declaration site in the compiler tokens.
      const source = compiler.tokens(card.module);
      const sites = source.filter(
        (t, i) =>
          t.token.kind === 'definition' &&
          t.token.text === card.name &&
          source[i - 1]?.token.text === 'pub',
      );
      assert.ok(
        sites.length > 0 && sites.every((t) => t.line !== card.line),
        `Missing public route for ${card.id}`,
      );
      visible = false;
    }
    const kind = card.kind === Kind.RATTLE_LEMMAS ? card.kind : Kind.RATTLE;
    assert.equal(item.kind, visible ? kind : Kind.RATTLE_PRIVATE, card.id);
    assert.equal(item.imports.length > 0, visible, card.id);
    if (visible) {
      assert.deepEqual(item.uses, references.get(card.id), card.id);
      resolved++;
    }
    if (card.publicRoute) {
      const { module, name } = card.publicRoute;
      assert.equal(exports.get(`${module}.${name}`), origin, card.id);
      assert.equal(item.imports.length, 1, card.id);
      assert.ok(
        item.imports[0].startsWith(`from ${module} `) && item.imports[0].endsWith(` use ${name}`),
        card.id,
      );
    }
    passed++;
  }
  record('visibility', { total: declarations.length, passed });
  record('references', { total: references.size, passed: resolved });
}

// Compiler references are generated only for the search index. The reviewed
// cards and discovery ledger retain their original signatures.
export function withCompiler(inventory: Inventory, registry: Registry[], write: () => void) {
  const directory = mkdtempSync(join(tmpdir(), 'lemma-compiler-'));
  try {
    const compiler = inspect(directory, inventory.projects);
    const exports = publicNames(compiler);
    const references = statementReferences(compiler.owners);
    const groups = new Map<string, (Registry | Upstream)[]>();
    for (const card of [...inventory.cards, ...registry]) {
      if (!card.imports) continue;
      if (!groups.has(card.module)) groups.set(card.module, []);
      groups.get(card.module)!.push(card);
    }
    const expected = new Map<string, string[]>();
    for (const [module, cards] of groups) {
      const names = references(compiler.modules.get(module)!.file, cards, compiler.tokens(module));
      for (const card of cards) {
        const uses = names.get(card.id)!;
        expected.set(card.id, uses);
        card.uses = [...uses];
      }
    }
    for (const [path, origin] of exports) {
      if (path !== origin) {
        inventory.reexports[path.replaceAll('\u25cc', '')] = origin.replaceAll('\u25cc', '');
      }
    }
    write();
    checkIndex(compiler, exports, expected);
    return exports;
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

// Compare the file supplied to CI, before regeneration can repair it.
// Derive both the target and the set of required aliases from AnTT.
export function checkAliases(bindings: Map<string, string>, aliases: Record<string, string>) {
  const origins = new Map<string, string>();
  for (const [name, target] of bindings) {
    origins.set(name.replaceAll('\u25cc', ''), target.replaceAll('\u25cc', ''));
  }
  assert.equal(origins.get('RattleGenerated.Prelude.length'), 'native.List.length');
  const cards = readIndex();
  const uses = cards
    .flatMap((card) => [card, ...applicationsOf(card)])
    .flatMap((card) => card.uses ?? card.names);
  const used = new Set(uses.map((name) => origins.get(name) ?? name));
  let total = 0;
  for (const [name, target] of origins) {
    if (name === target) continue;
    if (
      !used.has(target) &&
      !name.startsWith('RattleGenerated.Prelude.') &&
      !Object.hasOwn(aliases, name)
    ) {
      continue;
    }
    assert.equal(aliases[name], target, name);
    total++;
  }
  record('aliases', { total, passed: total });
}
