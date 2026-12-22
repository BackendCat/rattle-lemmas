import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isFamily, isUpstream, Kind, type Lemma } from '../../cli/catalog/card.mts';
import { readRecords } from '../../cli/catalog/jsonl.mts';
import { readAllCards } from '../../cli/catalog/read-index.mts';
import { RENAMES, renameNotice } from '../../cli/catalog/renames.mts';
import { COMMANDS, EXIT_MEANINGS, FLAGS } from '../../cli/commands/options.mts';
import { TOOLS } from '../../cli/mcp/server.mts';
import { RELEASE, ROOT, readJson } from '../../cli/paths.mts';
import { MAX_ID_LENGTH, MAX_NESTING, MAX_QUERY_LENGTH, MODES } from '../../cli/query/plan.mts';
import { searchReply } from '../../cli/search/reply.mts';
import { createResolver } from '../../cli/search/resolve.mts';
import { searchResult } from '../../cli/show/output.mts';
import { createShow } from '../../cli/show/show.mts';
import { checkImports } from '../checks/antt.mts';
import { record } from '../checks/results.mts';
import { stripComments } from '../index/declarations.mts';
import { writeSite } from '../index/site.mts';

type Fields = Record<string, string>;
type Surface = Record<
  | 'lemmas'
  | 'tactics'
  | 'unversioned'
  | 'aliases'
  | 'modules'
  | 'commands'
  | 'flags'
  | 'exits'
  | 'mcp'
  | 'json'
  | 'exports'
  | 'definitions'
  | 'limits'
  | 'choices',
  Fields
>;

export function aliases(directory: string, write = false) {
  for (const r of RENAMES) {
    const [, area, old] = r.old.split('.');
    const [, target, name] = r.new.split('.');
    assert.match(r.old, /^rattle_lemmas\.\w+\.[^.\s]+$/);
    assert.match(r.new, /^rattle_lemmas\.\w+\.[^.\s]+$/);
    assert.match(r.version, /^0\.\d+\.\d+$/);
    assert.notEqual(area, target, 'AnTT cannot re-export from the same module');
    const path = join(directory, 'src', `${area}.antt`);
    const text = readFileSync(path, 'utf8');
    const line = `pub from rattle_lemmas.${target} use ${name} as ${old}`;
    const active = stripComments(text)
      .split('\n')
      .some((row) => row.trim().replace(/\s+/g, ' ') === line);
    if (write && !active) {
      writeFileSync(
        path,
        text.replace(/^(?:--[^\n]*\n|\n)*/, (header) => `${header + line}\n`),
      );
    }
    checkImports([`from rattle_lemmas.${area} use ${old}`], directory);
    assert.ok(write || active, `Wrong alias target, expected ${line}`);
  }
}

// Exercise the serializers independently of which projects and witnesses are indexed.
function outputs() {
  const fields: Fields = {};
  const counts = new Map<string, number>();
  function observe(key: string, value: unknown) {
    counts.set(key, (counts.get(key) ?? 0) + 1);
    const type = /\.(kind|match|readAs)$/.test(key)
      ? JSON.stringify(value)
      : value === null
        ? 'null'
        : Array.isArray(value)
          ? 'array'
          : typeof value;
    const types = new Set(fields[key]?.split('|'));
    types.add(type);
    fields[key] = [...types].sort().join('|');
    if (Array.isArray(value)) {
      for (const item of value) observe(`${key}[]`, item);
    } else if (value && typeof value === 'object') {
      for (const [name, item] of Object.entries(value)) {
        observe(`${key}.${key.endsWith('.mounts') || key === 'kinds.counts' ? '*' : name}`, item);
      }
    }
  }
  const source = { repo: 'a/b', commit: 'c', path: 'A.antt', line: 1, licence: 'MIT' };
  const common = {
    name: 'a',
    statement: 'Bool',
    fingerprint: 'f',
    names: ['Bool'],
    area: 'A',
    checked: true,
    rattle: 'r',
    also_proved_by: 1,
    sources: [source, { ...source, licence: null }],
  };
  const location = { module: 'A', path: source.path, line: 1 };
  const route = {
    publicRoute: { module: 'A', name: 'a' },
    imports: ['from Rattle.std.specs.Lemmas.Fs use a'],
    mount: { 'Rattle.std': 'std' },
  };
  const context = {
    moduleParameters: '{l}',
    importFile: 'mod Consumer {l} where\nfrom A {l} use a',
  };
  const cards: Lemma[] = [
    { ...common, ...location, ...route, ...context, id: 'parameterized', kind: 'rattle' },
    { ...common, ...location, ...route, id: 'public', kind: 'rattle' },
    { ...common, ...location, id: 'hidden', kind: 'rattle-private' },
    { ...common, ...location, ...route, id: 'library', kind: 'rattle-lemmas', family: 'family' },
    {
      ...common,
      id: 'proof',
      kind: 'tactic',
      statement: 'True',
      copiedFrom: 'hidden',
      mount: {},
      imports: ['from A use a'],
      parameters: [],
      proof: 'a',
    },
    { ...common, ...location, id: 'private', kind: 'rattle-private' },
    {
      ...common,
      ...location,
      ...route,
      id: 'copy',
      kind: 'rattle-lemmas',
      family: 'other',
      copiedFrom: 'private',
    },
    { ...common, id: 'simple', kind: 'tactic', mount: {}, imports: [], parameters: [], proof: 'a' },
    { ...common, id: 'restricted', kind: 'link-only', witness: null, statement: null },
    {
      ...common,
      id: 'family',
      kind: 'rattle',
      declaration: 'public',
      demonstration: 'a',
      witness: 0,
    },
    {
      ...common,
      id: 'other',
      kind: 'rattle-private',
      declaration: 'hidden',
      witness: 0,
      statement: 'True',
      fingerprint: 'g',
    },
    {
      ...common,
      id: 'closed',
      kind: 'rattle',
      declaration: 'public',
      witness: null,
      statement: null,
    },
  ];
  const show = createShow(cards, { native: { mounts: { std: 'std' }, axioms: ['choice'] } });
  const resolve = createResolver(cards);
  observe('find', searchReply(RELEASE, {}, [], 'No results'));
  for (const card of cards) {
    const resolved = resolve(card);
    const alias = renameNotice(
      card.id === 'library' ? { old: 'old', new: card.id, version: '0.1.1' } : undefined,
    );
    observe('show', { ...show(card.id), ...alias });
    for (const input of [
      { name: 'a' },
      { statement: 'Bool' },
      { names: ['a'] },
      { statement: 'Nat' },
    ]) {
      const hit = searchResult(
        { ...card, match: input.names ? 'names' : 'exact' },
        input,
        resolved,
      );
      observe('find', searchReply(RELEASE, input, [{ ...hit, ...alias }]));
    }
  }
  // Read the files that ship, including any transformations at write time.
  const directory = mkdtempSync(join(tmpdir(), 'site-contract-'));
  try {
    writeSite(directory, cards);
    const api = join(directory, 'api/v1');
    const manifest = readJson<{ counts: Record<string, number> }>(join(api, 'kinds.json'));
    observe('kinds', manifest);
    for (const [kind, count] of Object.entries(manifest.counts)) {
      for (const { value } of readRecords(join(api, 'kind', `${kind}.jsonl`), { count })) {
        observe('kind', value);
      }
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
  for (const [key, count] of counts) {
    if (!key.includes('.')) continue;
    const parent = key.slice(0, key.lastIndexOf('.'));
    if (!key.endsWith('[]') && count < (counts.get(parent) ?? 0)) fields[key] += '?';
  }
  return fields;
}

function exportsOf(api: Surface, path: string, prefix = 'rattle_lemmas') {
  const file = existsSync(`${path}.antt`) ? `${path}.antt` : join(path, 'Lib.antt');
  const text = stripComments(readFileSync(file, 'utf8'));
  const add = (name: string) => (api.exports[`${prefix}.${name}`] = 'present');
  for (const [, name] of text.matchAll(/^[ \t]*(?:abbrev )?pub (?!mod |from )(?:data )?(\S+)/gm)) {
    add(name);
  }
  for (const [, body] of text.matchAll(/^pub data .*where((?:\n[ \t]+.*)+)/gm)) {
    for (const [, name] of body.matchAll(/^\s+(\S+) :/gm)) add(name);
  }
  for (const [, names] of text.matchAll(/^pub from \S+ use\s+((?:[^,\n]+,\s*)*[^,\n]+)/gm)) {
    for (const name of names.split(',')) {
      add(
        name
          .trim()
          .split(/\s+as\s+/)
          .at(-1)!,
      );
    }
  }
  for (const [, name] of text.matchAll(/^pub mod (\w+)/gm)) {
    const id = `${prefix}.${name}`;
    api.modules[id] = 'present';
    exportsOf(api, join(path, name), id);
  }
}

export function surface(cards: Lemma[], directory = ROOT): Surface {
  aliases(directory);
  const api: Surface = {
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
    exits: Object.fromEntries(EXIT_MEANINGS.entries()),
    mcp: {},
    json: outputs(),
    choices: { '--as': MODES.join('|') },
    limits: {
      query: String(MAX_QUERY_LENGTH),
      id: String(MAX_ID_LENGTH),
      depth: String(MAX_NESTING),
    },
  };
  exportsOf(api, join(directory, 'src'));
  for (const { name } of COMMANDS) api.commands[name] = name;
  for (const { name, flag, scopes } of FLAGS) api.flags[name] = [flag, ...scopes].join(' ');
  for (const { name, inputSchema } of TOOLS) {
    api.mcp[name] = inputSchema.type;
    for (const [field, schema] of Object.entries(inputSchema.properties!)) {
      const {
        type,
        enum: values,
        maxLength,
      } = schema as { type: string; enum?: string[]; maxLength?: number };
      const key = `${name}.${field}`;
      api.mcp[key] = type + (inputSchema.required?.includes(field) ? '' : '?');
      if (maxLength !== undefined) api.limits[key] = String(maxLength);
      if (values) api.choices[key] = values.join('|');
    }
  }
  for (const card of cards) {
    if (isUpstream(card)) continue; // Rattle owns these declaration ids.
    if (isFamily(card)) {
      assert.ok(
        api.unversioned[`${card.id.split('.')[0]}.*`],
        `Unclassified evidence id ${card.id}`,
      );
      continue;
    }
    const statements = card.kind === Kind.TACTIC ? api.tactics : api.lemmas;
    statements[card.id] = card.statement;
    api.definitions[card.id] = JSON.stringify(card.names);
  }
  for (const r of RENAMES) {
    assert.ok(api.modules[r.old.slice(0, r.old.lastIndexOf('.'))], `Unexported alias ${r.old}`);
    assert.ok(api.lemmas[r.new] && !api.lemmas[r.old], `Invalid rename ${r.old}`);
    api.lemmas[r.old] = api.lemmas[r.new];
    api.definitions[r.old] = api.definitions[r.new];
    api.aliases[r.old] = r.version;
  }
  return api;
}

export function compare(before: Surface, after: Surface, version: string) {
  const minor = (v: string) => Number(v.split('.')[1]);
  for (const [id, since] of Object.entries(after.aliases)) {
    if (!before.aliases[id]) assert.equal(since, version, `${id} must be introduced in ${version}`);
  }
  for (const [key, type] of Object.entries(after.mcp)) {
    if (key.includes('.') && before.mcp[key.split('.')[0]] && !before.mcp[key]) {
      assert.ok(type.endsWith('?'), `New required input ${key}`);
    }
  }
  for (const section of ['limits', 'choices'] as const) {
    for (const [key, value] of Object.entries(after[section])) {
      if (key.includes('.') && !before.mcp[key]) continue;
      const old = before[section][key];
      assert.ok(
        old &&
          (section === 'limits'
            ? Number(value) >= Number(old)
            : old.split('|').every((v) => value.split('|').includes(v))),
        `Tighter input ${key}`,
      );
    }
  }
  for (const section of Object.keys(before) as (keyof Surface)[]) {
    if (section === 'limits' || section === 'choices') continue;
    for (const [key, value] of Object.entries(before[section])) {
      if (section === 'mcp' && after.mcp[key] === `${value}?`) continue;
      if (section === 'json' && value.endsWith('?') && after.json[key] === value.slice(0, -1)) {
        continue;
      }
      if (section === 'flags' && after.flags[key]) {
        const [action, ...scope] = value.split(' ');
        const [next, ...contexts] = after.flags[key].split(' ');
        if (
          action === next &&
          (contexts.includes('*') || scope.every((s) => contexts.includes(s)))
        ) {
          continue;
        }
      }
      const since = before.aliases[key];
      if (
        ['lemmas', 'aliases', 'definitions', 'exports'].includes(section) &&
        since &&
        !after.lemmas[key] &&
        version.endsWith('.0') &&
        minor(version) > minor(since) + Number(!since.endsWith('.0'))
      ) {
        continue;
      }
      assert.equal(after[section][key], value, `Removed or changed ${section} ${key}`);
    }
  }
}

export function checkPublic() {
  const api = surface(readAllCards());
  const snapshot = readJson<Surface>(join(ROOT, 'public.json'));
  assert.deepEqual(api, snapshot, 'Stale public.json. Run npm run regenerate');
  const git = (...args: string[]) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' });
  const last = git('tag', '--merged', 'HEAD', '--sort=-version:refname')
    .split('\n')
    .find(
      (tag) =>
        /^v\d+\.\d+\.\d+$/.test(tag) &&
        tag !== 'v0.1.0' &&
        `refs/tags/${tag}` !== process.env.GITHUB_REF,
    );
  if (last) {
    compare(JSON.parse(git('show', `${last}:public.json`)), api, RELEASE.version);
    console.log('Compatible with', last);
  } else {
    console.log('No published baseline yet. Compatibility checks start with 0.1.1.');
  }
  const entries = (surface: Surface) =>
    Object.values(surface).reduce((n, fields) => n + Object.keys(fields).length, 0);
  record('public', {
    total: entries(snapshot),
    passed: entries(api),
    note: last ? `public.json and ${last}` : 'public.json, no published baseline',
  });
}

if (import.meta.main) {
  writeFileSync(join(ROOT, 'public.json'), `${JSON.stringify(surface(readAllCards()), null, 2)}\n`);
}
