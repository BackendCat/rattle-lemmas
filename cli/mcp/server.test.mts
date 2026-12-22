import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { CallToolResultSchema } from '@modelcontextprotocol/sdk/types.js';
import { writeAreas } from '../../scripts/index/index-files.mts';
import { linkPromotions } from '../../scripts/library/registry.mts';
import { isFamily, Kind } from '../catalog/card.mts';
import { readAllCards } from '../catalog/read-index.mts';
import { ROOT } from '../paths.mts';

function fixture(t: TestContext) {
  const cwd = mkdtempSync(join(tmpdir(), 'registry-guide-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  for (const path of ['cli', 'package.json', 'UPSTREAM', 'antt-project.json']) {
    cpSync(join(ROOT, path), join(cwd, path), { recursive: true });
  }
  symlinkSync(join(ROOT, 'node_modules'), join(cwd, 'node_modules'), 'dir');
  mkdirSync(join(cwd, 'data'));
  writeFileSync(join(cwd, 'data/review-retirements.json'), '[]');
  return cwd;
}

test('the stdio server finds, identifies and explains how to import a lemma', async (t) => {
  const cwd = fixture(t);
  symlinkSync(join(ROOT, 'data/index'), join(cwd, 'data/index'), 'dir');
  const client = new Client({ name: 'rattle-lemmas-test', version: '1.0.0' });
  t.after(() => client.close());
  await client.connect(
    new StdioClientTransport({
      command: join(ROOT, 'node_modules/.bin/tsx'),
      args: [join(cwd, 'cli/cli.mts'), 'mcp'],
      cwd: tmpdir(),
    }),
  );

  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((tool) => tool.name).sort(), ['find_lemma', 'show_lemma']);

  async function call(name: string, args: Record<string, unknown>) {
    const result = CallToolResultSchema.parse(await client.callTool({ name, arguments: args }));
    const [block] = result.content;
    assert.ok(block.type === 'text');
    assert.ok(!result.isError, block.text);
    assert.deepEqual(result.structuredContent, JSON.parse(block.text));
    return result.structuredContent!;
  }

  for (const tool of tools) {
    assert.equal(tool.annotations?.readOnlyHint, true);
    assert.deepEqual(tool.inputSchema.required, [tool.name === 'find_lemma' ? 'query' : 'id']);
  }
  for (const [command, args] of [
    ['find', { query: 'length-take' }],
    ['show', { id: 'native.List.length-take' }],
  ] as const) {
    const cli = execFileSync(
      process.execPath,
      ['--import', 'tsx', 'cli/cli.mts', command, '--json', Object.values(args)[0]],
      { cwd, encoding: 'utf8' },
    );
    assert.deepEqual(await call(`${command}_lemma`, args), JSON.parse(cli));
  }
  const goal = '(a b : Bool) -> a && b = true -> b = true';
  const result = await call('find_lemma', { query: goal });
  assert.equal(result.readAs, 'goal');
  assert.ok(Array.isArray(result.results));
  assert.equal(result.results[0].id, 'tactic.and-right');
  const miss = await call('find_lemma', { query: 'take-lenth' });
  assert.deepEqual(miss.results, []);
  assert.match(String(miss.message), /take-length/);
  for (const args of [
    {},
    { query: ' ' },
    { names: [] },
    { query: 'x', as: 'bad' },
    { query: 'x'.repeat(4097) },
    { query: '('.repeat(65) },
  ]) {
    assert.equal((await client.callTool({ name: 'find_lemma', arguments: args })).isError, true);
  }
  for (const id of ['missing', 'x'.repeat(4096)]) {
    assert.equal((await client.callTool({ name: 'show_lemma', arguments: { id } })).isError, true);
  }
  for (const copy of readAllCards()) {
    if (copy.kind !== Kind.RATTLE_LEMMAS || !copy.copiedFrom) continue;
    const shown = await call('show_lemma', { id: copy.copiedFrom });
    assert.equal(shown.id, copy.copiedFrom);
    assert.deepEqual(shown.instead, { id: copy.id, imports: copy.imports });
  }
});

test('promotion redirects the original unresolved id and retains its sources', async (t) => {
  const cards = readAllCards();
  const original = cards.find((c) => c.id === 'family.14');
  assert.ok(original && isFamily(original));
  delete original.library;
  const sources = structuredClone(original.sources);
  const template = cards.find(
    (c) => c.kind === Kind.RATTLE_LEMMAS && c.fingerprint !== original.fingerprint,
  );
  assert.ok(template && template.kind === Kind.RATTLE_LEMMAS);
  const promoted = {
    ...template,
    id: 'prelude.cond-false',
    name: 'cond-false',
    module: 'rattle_lemmas.Prelude',
    family: `harvest.${original.fingerprint}`,
    fingerprint: original.fingerprint,
    names: original.names,
    statement: original.statement!,
    imports: ['from rattle_lemmas.Prelude use cond-false'],
  };
  assert.throws(
    () => linkPromotions([original], [{ ...promoted, names: ['different'] }]),
    /definitions/,
  );
  linkPromotions([original], [template]);
  assert.equal(original.library, undefined);
  linkPromotions([original], [promoted]);
  const cwd = fixture(t);
  mkdirSync(join(cwd, 'data/index'));
  cpSync(join(ROOT, 'data/index/projects.json'), join(cwd, 'data/index/projects.json'));
  cpSync(join(ROOT, 'data/index/reexports.json'), join(cwd, 'data/index/reexports.json'));
  writeAreas(join(cwd, 'data/index'), [
    ['Prelude', [original, promoted].map((c) => ({ ...c, area: 'Prelude' }))],
  ]);
  const client = new Client({ name: 'promotion-test', version: '1' });
  t.after(() => client.close());
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ['--import', 'tsx', 'cli/cli.mts', 'mcp'],
      cwd,
    }),
  );
  async function call(name: string, args: object) {
    return CallToolResultSchema.parse(await client.callTool({ name, arguments: { ...args } }))
      .structuredContent!;
  }
  const guide = await call('show_lemma', { id: original.id });
  assert.equal(guide.id, promoted.id);
  assert.deepEqual(guide.imports, promoted.imports);
  assert.deepEqual(guide.evidence, { id: original.id, statement: original.statement, sources });
  const hits = await call('find_lemma', { query: original.statement, as: 'goal' });
  assert.ok(Array.isArray(hits.results));
  assert.deepEqual(
    hits.results.map((c) => c.id),
    [promoted.id],
  );
});
