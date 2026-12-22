// One file per card. Each alias uses just the public name as its proof.
// A few private type dependencies require the original lexical scope.
import { execFileSync, spawnSync } from 'node:child_process';
import {
  cpSync,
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
import { type Family, Kind, type Upstream } from '../../cli/catalog/card.mts';
import { readIndex } from '../../cli/catalog/read-index.mts';
import { checkout } from '../../cli/paths.mts';
import { tokens } from '../../cli/query/syntax.mts';
import { createResolver } from '../../cli/search/rank.mts';
import { prepareSpecs } from '../../cli/setup/specs.mts';
import { levelBinder, moduleArgs, stripComments } from '../index/declarations.mts';
import { indexUpstream } from '../index/index-upstream.mts';
import { checkDeclaration, type Snippet, snippets, statementProbe } from './installed.mts';
import type { Guide } from './parity.mts';
import { record } from './results.mts';

// Universe parameters on declarations go before the colon in AnTT.
export function alias(statement: string, name: string, rhs: string) {
  const levels: string[] = [];
  const type = statement.replace(levelBinder, (_, prefix, level) => {
    levels.push(level);
    return prefix;
  });
  const params = levels.length > 0 ? ` {${levels.join(' ')}}` : '';
  return `${name + params} : ${type}\n${name} = ${rhs}\n`;
}

function consumer(card: Upstream, parameters: string, name: string, imports?: string[]) {
  if (!card.imports) throw new Error(`Missing import for ${card.id}`);
  const raw = readFileSync(join(checkout, card.path), 'utf8');
  // In native.Nat a comma follows the subtraction name ending in "--".
  const source = imports
    ? stripComments(raw)
    : stripComments(raw.replaceAll('--,', '\u0000,')).replaceAll('\u0000', '--');
  const before: string[] = [];
  const after = imports ? [...imports] : [card.imports[0]];
  // Restore public notation (including projections opened on a module
  // argument such as F.field) and only the support names we need.
  const opened = source.match(/^open .*(?:\n[ \t]+.+)*/gm) ?? [];
  const words = new Set(
    tokens(imports ? parameters : [parameters, card.statement, ...opened].join(' ')).flatMap(
      (w) => [w, w.split('.')[0]],
    ),
  );
  // Keep importFile generation independent of the extra context for aliases.
  if (!imports) {
    for (const word of card.statement.split(/[\s(){}:,]+/)) words.add(word);
  }
  const needed = (name: string) =>
    words.has(name) ||
    words.has(name.replaceAll('\u25cc', '')) ||
    (['[]', '\u25cc\u2237\u25cc'].includes(name) && words.has('[')) ||
    (!imports &&
      (name.startsWith('the_') ||
        /^[\u211a\u211d]_(archimedean|complete|field)$/.test(name) ||
        (name === '\u2225\u25cc\u2225\u2082' && words.has('\u2225\u2082'))));
  const local = card.imports[0].split(' use ')[0];
  // Use the public re-exports of private List, Quot and Indexed helpers.
  for (const [, from, list] of source.matchAll(
    /^(?:(?:unfoldable|abbrev|pub) )*from (.+?) use[ \t]*(.*(?:\n[ \t]+.+)*)/gm,
  )) {
    const items = list
      .split(',')
      .map((s) => s.trim())
      .filter((item) => needed(item.split(/\s+as\s+/).at(-1)!));
    if (items.length === 0) continue;
    let target = from;
    if (from.startsWith('std.List.')) target = 'std.List';
    if (!imports && /^native\.(Int|Rat)\.(?!Frac$|Dec$)/.test(from)) {
      target = from.split('.').slice(0, 2).join('.');
    }
    if (!imports && from.startsWith('std.WellFounded.')) target = 'std.WellFounded';
    if (from.startsWith('std.Quot.Defs')) target = from.replace('std.Quot.Defs', 'std.Quot');
    if (from.startsWith('std.M.Indexed.')) target = local.slice(5);
    (target.includes(' ') ? after : before).push(`from ${target} use ${items.join(', ')}`);
  }
  for (const [, from, args, as] of source.matchAll(
    /^(?:pub )?use (\S+)( (?!as ).*?)?(?: as (\S+))?$/gm,
  )) {
    const prefix = `${as ?? from.split('.').at(-1)}.`;
    if (![...words].some((w) => w.startsWith(prefix))) continue;
    const target = from
      .replace(/^std\.List\.(Defs|Base|Membership)$/, 'std.List')
      .replace(/^native\.Rat\.Defs$/, 'native.Rat')
      .replace(/^std\.WellFounded\.Defs\./, 'std.WellFounded.');
    const rename = as ?? (from === 'std.List.Membership' ? 'Membership' : undefined);
    (args ? after : before).push(`use ${target}${args ?? ''}${rename ? ` as ${rename}` : ''}`);
  }
  // These projections are opened on an explicit argument of an anonymous
  // section. Quantify that argument on the consumer and apply it on the RHS.
  const section =
    !imports &&
    /^native\.(Int|Rat)\.Universal$/.test(card.module) &&
    /^mod _ (.+(?:\n +.+)*) where\n {2}(open \S+ use .+)$/m.exec(source);
  const binder = section ? section[1].replace(/\s+/g, ' ') : undefined;
  const scoped = section && binder && card.statement.startsWith(`${binder} \u2192 `);
  const header = `mod ${name} ${scoped ? binder : parameters} where`;
  if (imports) return [...before, header, ...after].join('\n');
  const locals = new Set<string>();
  if (card.module === 'std.Quot.Defs' && needed('mk')) locals.add('mk');
  // Fields belong to their record and are not standalone imports.
  const topLevel = source.replace(
    /^([ \t]*)pub record .*(?:\n\1[ \t]+.*)*/gm,
    (line) => line.split('\n')[0],
  );
  for (const [, id] of topLevel.matchAll(
    /^[ \t]*(?:(?:abbrev|unfoldable|opaque|instance) )*pub (?:data |record )?(\S+)\s*[:{(]/gm,
  )) {
    if (needed(id) && id !== card.name) locals.add(id);
  }
  for (const [data] of source.matchAll(/^pub data .*(?:\n[ \t]+.+)*/gm)) {
    for (const [, names] of data.matchAll(/^[ \t]+([^:\n]+) :/gm)) {
      for (const id of names.split(/\s+/)) {
        if (needed(id)) locals.add(id);
      }
    }
  }
  for (const id of locals) {
    const route =
      local.startsWith('from std.List.') && ['Perm', 'Subperm', 'IsChain'].includes(id)
        ? 'from std.List'
        : local;
    after.push(`${route} use ${id}`);
  }
  const fixity = (source.match(/^infix[lr]? .+/gm) ?? [])
    .map((line) => line.split(' '))
    .map(([kind, n, ...ops]) => [
      kind,
      n,
      ...ops.filter((op) => opened.some((o) => o.includes(op))),
    ])
    .filter((f) => f.length > 2)
    .map((f) => f.join(' '));
  return [
    ...before,
    header,
    ...after,
    ...fixity,
    ...opened,
    ...(scoped ? [section[2]] : []),
    alias(
      scoped ? card.statement.slice(binder.length + 3) : card.statement,
      'probe',
      card.publicRoute.name + (scoped ? moduleArgs(binder) : ''),
    ).replace(/(: unfold (\S+) in .*\n)/, '$1unfolding $2\n'),
  ].join('\n');
}

export function importContext(card: Upstream, moduleParameters: string) {
  return {
    moduleParameters,
    importFile: consumer(card, moduleParameters, 'Consumer', card.imports),
  };
}

type Inventory = ReturnType<typeof indexUpstream>;

// AnTT reports "`name` is not in scope" for these private abbreviations.
// Check the alias outside all sections in a copy of the defining file.
// auditInstalled still checks each public import separately.
const privateSupport = new Map([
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
]);

// Keep private siblings, parameterized headers and relative references in
// their original scope. Only write to independent copies in the audit tree.
function localAliases(dir: string, projects: Inventory['projects'], local: Set<Upstream>) {
  const sources = new Map<string, Upstream[]>();
  const copied = new Set<string>();
  for (const card of local) {
    const project = projects.find((p) => p.name === Object.keys(card.mount!)[0]);
    let file: string;
    if (project) {
      const base = project.mounts![project.name];
      const directory = join(dir, project.name);
      if (!copied.has(base)) {
        cpSync(join(checkout, base, 'src'), join(directory, 'src'), {
          recursive: true,
          dereference: true,
        });
        const mounts = Object.fromEntries(
          Object.entries(project.mounts!)
            .filter(([name]) => name !== project.name)
            .map(([name, path]) => [name, join(checkout, path)]),
        );
        writeFileSync(join(directory, 'antt-project.json'), JSON.stringify({ ...project, mounts }));
        copied.add(base);
      }
      file = join(directory, card.path.slice(base.length));
    } else {
      file = join(dir, 'Rattle/src', card.path.slice('rattle/library/'.length));
    }
    if (!sources.has(file)) sources.set(file, []);
    sources.get(file)!.push(card);
  }
  for (const [file, cards] of sources) {
    const source = readFileSync(file, 'utf8');
    const probes = cards.map((card, index) => {
      const missing = privateSupport.get(card.id)!;
      if (!tokens(card.statement).includes(missing) || !source.includes(`abbrev ${missing} :`)) {
        throw new Error(`Review private support for ${card.id}`);
      }
      console.log(card.id, `\`${missing}\` is not in scope. Checking in a copy of ${card.module}`);
      return alias(card.statement, `probe${index}`, card.name);
    });
    // Replace the entry itself even if a recursive project copy preserved
    // a symlink to a third-party source.
    writeFileSync(`${file}.probe`, `${source}\n${probes.join('\n')}`, { flag: 'wx' });
    renameSync(`${file}.probe`, file);
    const output = execFileSync(
      join(checkout, 'antt/target/release/antt'),
      ['report', '--no-cache', file],
      { encoding: 'utf8', maxBuffer: 128 << 20 },
    );
    const report: {
      verdict: string;
      trust: { assumed: string[]; on_trust: string[] };
      declarations: {
        name: string;
        kernel_checked: boolean;
        status: string;
        assumed: boolean;
      }[];
    } = JSON.parse(output);
    if (
      report.verdict !== 'accepted' ||
      report.trust.assumed.length > 0 ||
      report.trust.on_trust.length > 0 ||
      cards.some(
        (_, i) =>
          !report.declarations.some(
            (d) =>
              d.name === `probe${i}` && d.kernel_checked && d.status === 'admitted' && !d.assumed,
          ),
      )
    ) {
      throw new Error(`Unverified aliases in ${file}`);
    }
  }
}

function mountConsumers(dir: string, projects: Inventory['projects']) {
  const specs = join(dir, 'Rattle');
  const project = prepareSpecs(specs, checkout);
  const mounts: Record<string, string> = { ...project.mounts, Rattle: specs };
  for (const p of projects) mounts[p.name] = join(checkout, p.mounts![p.name]);
  // Classical reals use excluded middle and choice. This allowance is confined
  // to the import audit and never applies to registry proofs or answers.
  const config = { ...project, name: 'Audit', mounts, axioms: ['Prim.Axiom.lem', 'Prim.Axiom.ac'] };
  writeFileSync(join(dir, 'antt-project.json'), JSON.stringify(config));
}

interface Report {
  verdict: string;
  trust: { assumed: string[]; on_trust_by_module: unknown[] };
  declared: Record<string, string[]>;
  modules: {
    name: string;
    verdict: string;
    kernel_checked: boolean;
    counts: { with_holes: number; admitted_by_signature: number };
    leads_to: string[];
    rests_on?: string[];
  }[];
}

function accepted(verdict: string) {
  return verdict === 'accepted' || verdict === 'accepted:with-axioms';
}

export function auditConsumers({ cards, named, projects }: Inventory, families?: Family[]) {
  const probes = new Map(named);
  const targets = new Map([...named].map(([card, params]) => [card.id, { card, params }]));
  for (const family of families ?? []) {
    if (family.kind !== Kind.RATTLE) continue;
    const target = targets.get(family.declaration);
    if (!target) continue;
    probes.set({ ...target.card, id: family.id }, target.params);
  }
  // The pin maintenance command requests only the named section audit.
  const local = new Set([...probes.keys()].filter((card) => privateSupport.has(card.id)));
  if (families) {
    for (const card of cards) {
      if (card.kind !== Kind.RATTLE) continue;
      if (privateSupport.has(card.id)) local.add(card);
      if (!named.has(card)) probes.set(card, '');
    }
    if (local.size !== privateSupport.size) throw new Error('Stale private statement support');
  }
  if (probes.size === 0) throw new Error('No public imports found');
  const dir = mkdtempSync(join(tmpdir(), 'lemma-consumers-'));
  try {
    mountConsumers(dir, projects);
    mkdirSync(join(dir, 'src'));
    const files = new Map<string, Upstream>();
    for (const [card, parameters] of probes) {
      if (local.has(card)) continue;
      const name = `C${files.size}`;
      files.set(name, card);
      const file = join(dir, 'src', `${name}.antt`);
      writeFileSync(file, consumer(card, parameters, name));
    }
    const root = [...files.keys()].map((name) => `pub mod ${name}\n`).join('');
    writeFileSync(join(dir, 'src/Lib.antt'), root);
    const result = spawnSync(
      join(checkout, 'antt/target/release/antt'),
      ['report', '--declared', '--no-cache', 'src'],
      {
        cwd: dir,
        encoding: 'utf8',
        maxBuffer: 128 << 20,
      },
    );
    if (result.error || !result.stdout || ![0, 1, 2].includes(result.status ?? -1)) {
      throw result.error ?? new Error(`Consumer audit failed: ${result.stderr}`);
    }
    const report: Report = JSON.parse(result.stdout);
    if (
      report.trust.assumed.some((a) => a !== 'Prim.Axiom.lem' && a !== 'Prim.Axiom.ac') ||
      report.trust.on_trust_by_module.length > 0
    ) {
      throw new Error('Unexpected trust in consumer audit');
    }
    // AnTT can admit a probe while a transitive dependency has errors.
    // Exclude the entire affected set, then CI rechecks the filtered project.
    const bad = new Set(
      report.modules
        .filter(
          (m) =>
            !accepted(m.verdict) ||
            !m.kernel_checked ||
            m.counts.with_holes ||
            m.counts.admitted_by_signature,
        )
        .map((m) => m.name),
    );
    const modules = new Map(report.modules.map((m) => [m.name, m]));
    let previous: number;
    do {
      previous = bad.size;
      for (const m of report.modules) {
        if (m.leads_to.some((d) => bad.has(d) || !modules.has(d))) bad.add(m.name);
      }
    } while (bad.size !== previous);
    const failed: Upstream[] = [];
    localAliases(dir, projects, local);
    const verified = new Set(local);
    for (const [name, card] of files) {
      const key = `Audit.${name}`;
      const module = modules.get(key);
      if (!module) throw new Error(`Missing consumer module for ${card.id}`);
      const project = projects.find((p) => p.name === Object.keys(card.mount!)[0]);
      if (module.rests_on?.some((axiom) => !project?.axioms?.includes(axiom))) {
        throw new Error(`Unexpected assumption for ${card.id}: ${module.rests_on.join(', ')}`);
      }
      if (bad.has(key) || !report.declared[key]?.includes('probe')) {
        failed.push(card);
      } else {
        verified.add(card);
      }
    }
    if (failed.length === 0 && (result.status !== 0 || !accepted(report.verdict) || bad.size)) {
      throw new Error(`Consumer project failed: ${report.verdict} ${result.stderr}`);
    }
    if (families && failed.length === 0) {
      const declarations = cards.filter((card) => card.kind === Kind.RATTLE);
      record('statements', {
        total: declarations.length,
        passed: declarations.filter((c) => verified.has(c)).length,
        note: `${local.size} checked in defining scope`,
      });
    }
    console.log(
      files.size + local.size,
      'consumer aliases,',
      failed.length,
      'unavailable, assumptions:',
      report.trust.assumed,
    );
    return failed;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// Exercise the installed serializer and the actual projects it suggests.
// A module per pasted snippet prevents accidental imports from a neighbour.
export function auditInstalled(directory: string, guides: Map<string, Guide>) {
  const cards = readIndex();
  const resolve = createResolver(cards);
  const inventory = indexUpstream();
  for (const card of inventory.cards) {
    if (card.kind !== Kind.RATTLE) continue;
    Object.assign(card, statementProbe(card, guides.get(card.id)!));
  }
  const families = cards.filter((card): card is Family => 'witness' in card);
  const failed = auditConsumers(inventory, families);
  if (failed.length > 0) {
    throw new Error(`Unusable public imports: ${failed.map((c) => c.id).join(', ')}`);
  }

  const passed = { imports: 0, examples: 0, applications: 0 };
  const totals = { ...passed };
  const groups = new Map<string, Snippet[]>();
  let parameterized = 0;
  for (const card of cards) {
    const item = guides.get(card.id)!;
    const key = JSON.stringify({ ...item.project, name: 'Audit' });
    if (!groups.has(key)) groups.set(key, []);
    const rows = groups.get(key)!;
    if (item.importFile) parameterized++;
    for (const row of snippets(resolve(card), item)) {
      totals[row.kind]++;
      rows.push(row);
    }
  }
  for (const [project, rows] of groups) {
    if (rows.length === 0) continue;
    const cwd = mkdtempSync(join(directory, 'audit-'));
    for (const path of ['node_modules', 'rattle']) {
      symlinkSync(join(directory, path), join(cwd, path), 'dir');
    }
    writeFileSync(join(cwd, 'antt-project.json'), project);
    mkdirSync(join(cwd, 'src'));
    const modules = rows.map(({ text }, i) => {
      // Only rename the module to keep files separate in this batch.
      const file = text.replace(/^mod Consumer /m, `mod C${i} `);
      writeFileSync(join(cwd, `src/C${i}.antt`), `${file}\n`);
      return `pub mod C${i}\n`;
    });
    writeFileSync(join(cwd, 'src/Lib.antt'), modules.join(''));
    const run = spawnSync(
      join(checkout, 'antt/target/release/antt'),
      ['report', '--declared', '--no-cache', 'src'],
      { cwd, encoding: 'utf8', maxBuffer: 128 << 20 },
    );
    if (run.error || !run.stdout) throw run.error ?? new Error(run.stderr);
    const report: Report = JSON.parse(run.stdout);
    const bad = report.modules.filter(
      (m) =>
        !accepted(m.verdict) ||
        !m.kernel_checked ||
        m.counts.with_holes ||
        m.counts.admitted_by_signature,
    );
    if (
      run.status ||
      bad.length > 0 ||
      !accepted(report.verdict) ||
      report.trust.on_trust_by_module.length > 0 ||
      report.trust.assumed.some((a) => a !== 'Prim.Axiom.lem')
    ) {
      const names = bad.map((m) => rows[Number(m.name.split('.C')[1])]?.id ?? m.name);
      throw new Error(`Failed installed project ${project}: ${names.join(', ')}${run.stderr}`);
    }
    const checked = new Set(report.modules.map((m) => m.name));
    rows.forEach((row, i) => {
      const { id, kind } = row;
      if (!checked.has(`Audit.C${i}`)) throw new Error(`Unchecked import or example ${id}`);
      checkDeclaration(row, report.declared[`Audit.C${i}`]);
      passed[kind]++;
    });
  }
  const { imports, examples, applications } = totals;
  record('imports', { total: imports, passed: passed.imports });
  record('examples', { total: examples, passed: passed.examples });
  record('applications', { total: applications, passed: passed.applications });
  console.log(
    'Installed consumers:',
    imports,
    'imports including',
    parameterized,
    'parameterized,',
    examples,
    'examples,',
    applications,
    'family applications',
  );
}
