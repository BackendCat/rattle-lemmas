/**
 * The public contract: every id, name, command, flag, exit code and JSON field that users can
 * rely on. Run as a script it writes the contract to `public.json`. The checks compare that
 * file with the code and with the last release.
 *
 * @example
 * ```sh
 * npx tsx scripts/release/public.mts
 * ```
 * @module
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isFamily, isUpstream, Kind, type Lemma } from '../../cli/catalog/card.mts';
import { readRecords } from '../../cli/catalog/jsonl.mts';
import { readAllCards } from '../../cli/catalog/read-index.mts';
import { RENAMES, type Rename, renameNotice } from '../../cli/catalog/renames.mts';
import { COMMANDS, EXIT_MEANINGS, FLAGS, Scope } from '../../cli/commands/options.mts';
import { TOOLS } from '../../cli/mcp/server.mts';
import { RELEASE, ROOT, readJson } from '../../cli/paths.mts';
import { MAX_ID_LENGTH, MAX_NESTING, MAX_QUERY_LENGTH, MODES } from '../../cli/query/plan.mts';
import { Match } from '../../cli/search/match.mts';
import { searchReply } from '../../cli/search/reply.mts';
import { createResolver } from '../../cli/search/resolve.mts';
import { toSearchResult } from '../../cli/show/output.mts';
import { createShow } from '../../cli/show/show.mts';
import { checkImports } from '../checks/antt.mts';
import { publicName } from '../checks/consumer-files.mts';
import { Check, record } from '../checks/results.mts';
import { stripComments } from '../index/declarations.mts';
import { writeSite } from '../index/site.mts';
import { RENAMED_ID, SAMPLE_CARDS } from './contract-samples.mts';

export const Section = {
  LEMMAS: 'lemmas',
  TACTICS: 'tactics',
  UNVERSIONED: 'unversioned',
  ALIASES: 'aliases',
  MODULES: 'modules',
  COMMANDS: 'commands',
  FLAGS: 'flags',
  EXITS: 'exits',
  MCP: 'mcp',
  JSON: 'json',
  EXPORTS: 'exports',
  DEFINITIONS: 'definitions',
  LIMITS: 'limits',
  CHOICES: 'choices',
} as const;
export type Section = (typeof Section)[keyof typeof Section];

type Fields = Record<string, string>;
export type Surface = Record<Section, Fields>;

/** The sections with the id of a lemma, which can go when its alias does. */
const ISSUED_NAMES: Section[] = [
  Section.LEMMAS,
  Section.ALIASES,
  Section.DEFINITIONS,
  Section.EXPORTS,
];

/** The value of a name that is public by itself. */
const PRESENT = 'present';

/** Released before `public.json` existed, so there is nothing to compare with. */
const FIRST_RELEASE = 'v0.1.0';

export function checkPublic() {
  const current = surface(readAllCards());
  const snapshot = readJson<Surface>(join(ROOT, 'public.json'));
  assert.deepEqual(current, snapshot, 'Stale public.json. Run npm run regenerate');

  const tags = git('tag', '--merged', 'HEAD', '--sort=-version:refname').split('\n');
  const last = tags.find(isBaseline);
  if (last) {
    compare(JSON.parse(git('show', `${last}:public.json`)), current, RELEASE.version);
    console.log('Compatible with', last);
  } else {
    console.log('No published baseline yet. Compatibility checks start with 0.1.1.');
  }

  record(Check.PUBLIC, {
    total: fieldCount(snapshot),
    passed: fieldCount(current),
    note: last ? `public.json and ${last}` : 'public.json, no published baseline',
  });
}

function git(...args: string[]): string {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' });
}

/** A release that this version follows, not the one being built. */
function isBaseline(tag: string): boolean {
  if (tag === FIRST_RELEASE || `refs/tags/${tag}` === process.env.GITHUB_REF) return false;
  return /^v\d+\.\d+\.\d+$/.test(tag);
}

function fieldCount(contract: Surface): number {
  return Object.values(contract).flatMap(Object.keys).length;
}

export function surface(cards: Lemma[], directory = ROOT): Surface {
  checkRenames(directory);
  const contract: Surface = {
    modules: {},
    exports: {},
    definitions: {},
    lemmas: {},
    tactics: {},
    aliases: {},
    unversioned: {
      'Rattle declarations': 'upstream revision',
      'family.*': 'snapshot',
      'harvest.*': 'harvest',
    },
    commands: {},
    flags: {},
    exits: EXIT_MEANINGS,
    mcp: {},
    json: outputs(),
    choices: { '--as': MODES.join('|') },
    limits: {
      query: String(MAX_QUERY_LENGTH),
      id: String(MAX_ID_LENGTH),
      depth: String(MAX_NESTING),
    },
  };

  addExports(contract, join(directory, 'src'), 'rattle_lemmas');
  for (const { name } of COMMANDS) {
    contract.commands[name] = name;
  }
  for (const { spelling, flag, scopes } of FLAGS) {
    contract.flags[spelling] = [flag, ...scopes].join(' ');
  }
  addTools(contract);
  addCards(contract, cards);
  addRenames(contract);
  return contract;
}

function addExports(contract: Surface, path: string, prefix: string) {
  const file = existsSync(`${path}.antt`) ? `${path}.antt` : join(path, 'Lib.antt');
  const text = stripComments(readFileSync(file, 'utf8'));
  const names: string[] = [];
  for (const [, name] of text.matchAll(/^[ \t]*(?:abbrev )?pub (?!mod |from )(?:data )?(\S+)/gm)) {
    names.push(name);
  }
  for (const [, body] of text.matchAll(/^pub data .*where((?:\n[ \t]+.*)+)/gm)) {
    for (const [, name] of body.matchAll(/^\s+(\S+) :/gm)) names.push(name);
  }
  for (const [, entries] of text.matchAll(/^pub from \S+ use\s+((?:[^,\n]+,\s*)*[^,\n]+)/gm)) {
    names.push(...entries.split(',').map(publicName));
  }
  for (const name of names) {
    contract.exports[`${prefix}.${name}`] = PRESENT;
  }

  for (const [, name] of text.matchAll(/^pub mod (\w+)/gm)) {
    const module = `${prefix}.${name}`;
    contract.modules[module] = PRESENT;
    addExports(contract, join(path, name), module);
  }
}

/** The part of a JSON schema that the tools use for their inputs. */
interface InputSchema {
  type: string;
  enum?: string[];
  maxLength?: number;
}

function addTools(contract: Surface) {
  for (const { name, inputSchema } of TOOLS) {
    const { type, required = [], properties = {} } = inputSchema;
    contract.mcp[name] = type;
    for (const [field, input] of Object.entries(properties as Record<string, InputSchema>)) {
      const key = `${name}.${field}`;
      contract.mcp[key] = input.type + (required.includes(field) ? '' : '?');
      if (input.maxLength !== undefined) contract.limits[key] = String(input.maxLength);
      if (input.enum) contract.choices[key] = input.enum.join('|');
    }
  }
}

function addCards(contract: Surface, cards: Lemma[]) {
  for (const card of cards) {
    if (isUpstream(card)) continue; // Rattle owns these declaration ids.
    if (isFamily(card)) {
      const pattern = `${card.id.split('.')[0]}.*`;
      assert.ok(contract.unversioned[pattern], `Unclassified evidence id ${card.id}`);
      continue;
    }

    const statements = card.kind === Kind.TACTIC ? contract.tactics : contract.lemmas;
    statements[card.id] = card.statement;
    contract.definitions[card.id] = JSON.stringify(card.names);
  }
}

/** Keeps the old id of a renamed lemma in the contract, with the statement of the new one. */
function addRenames({ lemmas, definitions, aliases, modules }: Surface) {
  for (const rename of RENAMES) {
    const module = rename.old.slice(0, rename.old.lastIndexOf('.'));
    assert.ok(modules[module], `Unexported alias ${rename.old}`);
    assert.ok(lemmas[rename.new] && !lemmas[rename.old], `Invalid rename ${rename.old}`);
    lemmas[rename.old] = lemmas[rename.new];
    definitions[rename.old] = definitions[rename.new];
    aliases[rename.old] = rename.version;
  }
}

/** Re-exports each renamed lemma from its old module, so that old imports keep working. */
export function writeRenames(directory: string) {
  for (const rename of RENAMES) {
    const { file, line } = reexportOf(rename, directory);
    const text = readFileSync(file, 'utf8');
    if (hasLine(text, line)) continue;
    // A function, because a name can contain "$", which has a meaning in a replacement.
    const updated = text.replace(/^(?:--[^\n]*\n|\n)*/, (header) => `${header}${line}\n`);
    writeFileSync(file, updated);
  }
  checkRenames(directory);
}

export function checkRenames(directory: string) {
  for (const rename of RENAMES) {
    const { file, line, oldImport } = reexportOf(rename, directory);
    checkImports([oldImport], directory);
    assert.ok(hasLine(readFileSync(file, 'utf8'), line), `Wrong alias target, expected ${line}`);
  }
}

function reexportOf(rename: Rename, directory: string) {
  const qualifiedName = /^rattle_lemmas\.\w+\.[^.\s]+$/;
  assert.match(rename.old, qualifiedName);
  assert.match(rename.new, qualifiedName);
  assert.match(rename.version, /^0\.\d+\.\d+$/);

  const [, area, oldName] = rename.old.split('.');
  const [, target, name] = rename.new.split('.');
  assert.notEqual(area, target, 'AnTT cannot re-export from the same module');
  return {
    file: join(directory, 'src', `${area}.antt`),
    line: `pub from rattle_lemmas.${target} use ${name} as ${oldName}`,
    oldImport: `from rattle_lemmas.${area} use ${oldName}`,
  };
}

function hasLine(text: string, expected: string): boolean {
  const lines = stripComments(text).split('\n');
  return lines.some((line) => line.trim().replace(/\s+/g, ' ') === expected);
}

/** The JSON fields with their types, read from what the serializers make of the samples. */
function outputs(): Fields {
  const observed: Observed = { types: new Map(), counts: new Map() };
  observe(observed, 'find', searchReply(RELEASE, {}, [], 'No results'));
  observeLemmas(observed);
  observeSite(observed);

  const fields: Fields = {};
  for (const [key, types] of observed.types) {
    const parent = key.slice(0, key.lastIndexOf('.'));
    const count = observed.counts.get(key) ?? 0;
    const isItem = key.endsWith('[]');
    const isOptional = key.includes('.') && !isItem && count < (observed.counts.get(parent) ?? 0);
    fields[key] = [...types].sort().join('|') + (isOptional ? '?' : '');
  }
  return fields;
}

interface Observed {
  types: Map<string, Set<string>>;

  /** How often each key occurred. An optional field occurs less often than its parent. */
  counts: Map<string, number>;
}

function observeLemmas(observed: Observed) {
  const projects = { native: { mounts: { std: 'std' }, axioms: ['choice'] } };
  const show = createShow(SAMPLE_CARDS, projects);
  const resolve = createResolver(SAMPLE_CARDS);
  const rename = { old: 'old', new: RENAMED_ID, version: '0.1.1' };
  const queries = [{ name: 'a' }, { statement: 'Bool' }, { names: ['a'] }, { statement: 'Nat' }];

  for (const card of SAMPLE_CARDS) {
    const notice = renameNotice(card.id === RENAMED_ID ? rename : undefined);
    observe(observed, 'show', { ...show(card.id), ...notice });
    for (const query of queries) {
      const match = query.names ? Match.NAMES : Match.EXACT;
      const result = toSearchResult({ ...card, match }, query, resolve(card));
      observe(observed, 'find', searchReply(RELEASE, query, [{ ...result, ...notice }]));
    }
  }
}

/** Reads the files that ship, including any transformations at write time. */
function observeSite(observed: Observed) {
  const directory = mkdtempSync(join(tmpdir(), 'site-contract-'));
  try {
    writeSite(directory, SAMPLE_CARDS);
    const api = join(directory, 'api/v1');
    const manifest = readJson<{ counts: Record<string, number> }>(join(api, 'kinds.json'));
    observe(observed, 'kinds', manifest);
    for (const [kind, count] of Object.entries(manifest.counts)) {
      for (const { value } of readRecords(join(api, 'kind', `${kind}.jsonl`), { count })) {
        observe(observed, 'kind', value);
      }
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

function observe(observed: Observed, key: string, value: unknown) {
  const { types, counts } = observed;
  counts.set(key, (counts.get(key) ?? 0) + 1);
  types.set(key, (types.get(key) ?? new Set()).add(typeName(key, value)));

  if (Array.isArray(value)) {
    for (const item of value) observe(observed, `${key}[]`, item);
  } else if (value && typeof value === 'object') {
    // The keys of these records are data, not fields.
    const isOpen = key.endsWith('.mounts') || key === 'kinds.counts';
    for (const [name, item] of Object.entries(value)) {
      observe(observed, `${key}.${isOpen ? '*' : name}`, item);
    }
  }
}

/** The type of a value, or the value itself where the set of values is part of the contract. */
function typeName(key: string, value: unknown): string {
  if (/\.(kind|match|readAs)$/.test(key)) return JSON.stringify(value);
  if (value === null) return 'null';
  return Array.isArray(value) ? 'array' : typeof value;
}

/** Fails when users of `before` could break with `after`. */
export function compare(before: Surface, after: Surface, version: string) {
  for (const [id, since] of Object.entries(after.aliases)) {
    if (!before.aliases[id]) assert.equal(since, version, `${id} must be introduced in ${version}`);
  }
  for (const [key, type] of Object.entries(after.mcp)) {
    const [tool] = key.split('.');
    if (key.includes('.') && before.mcp[tool] && !before.mcp[key]) {
      assert.ok(type.endsWith('?'), `New required input ${key}`);
    }
  }
  for (const [key, limit] of Object.entries(after.limits)) {
    if (isNewInput(key, before)) continue;
    const isKept = before.limits[key] && Number(limit) >= Number(before.limits[key]);
    assert.ok(isKept, `Tighter input ${key}`);
  }
  for (const [key, choices] of Object.entries(after.choices)) {
    if (isNewInput(key, before)) continue;
    const isKept = before.choices[key] && includesAll(choices, before.choices[key], '|');
    assert.ok(isKept, `Tighter input ${key}`);
  }

  for (const section of Object.keys(before) as Section[]) {
    for (const [key, value] of Object.entries(before[section])) {
      const next = after[section][key];
      if (next === value || mayChange(section, value, next)) continue;
      const isIssuedName = ISSUED_NAMES.includes(section);
      if (isIssuedName && !after.lemmas[key] && isRetired(before.aliases[key], version)) continue;
      assert.equal(next, value, `Removed or changed ${section} ${key}`);
    }
  }
}

function isNewInput(key: string, before: Surface): boolean {
  return key.includes('.') && !before.mcp[key];
}

function includesAll(list: string, wanted: string, separator: string): boolean {
  const present = list.split(separator);
  return wanted.split(separator).every((word) => present.includes(word));
}

/** The changes to a value that no user can notice as a loss. */
function mayChange(section: Section, value: string, next?: string): boolean {
  switch (section) {
    case Section.MCP:
      return next === `${value}?`;
    case Section.JSON:
      return value.endsWith('?') && next === value.slice(0, -1);
    case Section.FLAGS:
      return next !== undefined && isWiderFlag(value, next);
    case Section.LIMITS:
    case Section.CHOICES:
      return true; // Compared above, where only a tighter input fails.
    case Section.LEMMAS:
    case Section.TACTICS:
    case Section.UNVERSIONED:
    case Section.ALIASES:
    case Section.MODULES:
    case Section.COMMANDS:
    case Section.EXITS:
    case Section.EXPORTS:
    case Section.DEFINITIONS:
      return false;
  }
}

function isWiderFlag(value: string, next: string): boolean {
  const [flag, ...scopes] = value.split(' ');
  const [nextFlag, ...nextScopes] = next.split(' ');
  if (flag !== nextFlag) return false;
  return nextScopes.includes(Scope.ANYWHERE) || scopes.every((scope) => nextScopes.includes(scope));
}

/** An alias stays for the minor line that introduced it and for one full line after that. */
function isRetired(since: string | undefined, version: string): boolean {
  if (!since || !version.endsWith('.0')) return false;
  const lastLine = minor(since) + (since.endsWith('.0') ? 0 : 1);
  return minor(version) > lastLine;
}

function minor(version: string): number {
  return Number(version.split('.')[1]);
}

if (import.meta.main) {
  writeFileSync(join(ROOT, 'public.json'), `${JSON.stringify(surface(readAllCards()), null, 2)}\n`);
}
