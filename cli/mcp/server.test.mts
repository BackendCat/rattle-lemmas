import assert from 'node:assert/strict';
import { cpSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { type CallToolResult, CallToolResultSchema } from '@modelcontextprotocol/sdk/types.js';
import { writeAreas } from '../../scripts/index/index-files.mts';
import { linkPromotions } from '../../scripts/library/registry.mts';
import { type Family, isFamily, Kind, type Registry } from '../catalog/card.mts';
import { readAllCards } from '../catalog/read-index.mts';
import { Command } from '../commands/options.mts';
import { ROOT } from '../paths.mts';
import { QueryMode } from '../query/plan.mts';
import type { SearchReply } from '../search/reply.mts';
import type { Guide } from '../show/show.mts';
import { cli, tempDir } from '../testing.mts';
import { ToolName } from './server.mts';

test('both tools are read-only and require their argument', async (t) => {
  const client = await connect(t);
  const { tools } = await client.listTools();

  assert.deepEqual(
    tools.map(({ name, inputSchema }) => [name, inputSchema.required]),
    [
      [ToolName.FIND, ['query']],
      [ToolName.SHOW, ['id']],
    ],
  );
  assert.ok(tools.every(({ annotations }) => annotations?.readOnlyHint));
});

test('the tools answer with the JSON of the command line', async (t) => {
  const client = await connect(t);
  const found = await callTool(client, ToolName.FIND, { query: 'length-take' });
  const shown = await callTool(client, ToolName.SHOW, { id: 'native.List.length-take' });

  assert.deepEqual(found, printed(Command.FIND, 'length-take'));
  assert.deepEqual(shown, printed(Command.SHOW, 'native.List.length-take'));
});

test('a goal is found, and a misspelled name gets a suggestion', async (t) => {
  const client = await connect(t);
  const goal = '(a b : Bool) -> a && b = true -> b = true';
  const found = await callTool<SearchReply>(client, ToolName.FIND, { query: goal });
  const missed = await callTool<SearchReply>(client, ToolName.FIND, { query: 'take-lenth' });

  assert.equal(found.readAs, QueryMode.GOAL);
  assert.equal(found.results[0].id, 'tactic.and-right');
  assert.deepEqual(missed.results, []);
  assert.match(missed.message!, /take-length/);
});

test('invalid arguments are errors of the tool, not of the protocol', async (t) => {
  const client = await connect(t);
  for (const [tool, args] of [
    [ToolName.FIND, {}],
    [ToolName.FIND, { query: ' ' }],
    [ToolName.FIND, { names: [] }],
    [ToolName.FIND, { query: 'x', as: 'bad' }],
    [ToolName.FIND, { query: 'x'.repeat(4097) }],
    [ToolName.FIND, { query: '('.repeat(65) }],
    [ToolName.SHOW, { id: 'missing' }],
    [ToolName.SHOW, { id: 'x'.repeat(4096) }],
  ] as const) {
    const { isError } = await request(client, tool, args);
    assert.equal(isError, true, JSON.stringify(args));
  }
});

test('a private original points to its copy in this library', async (t) => {
  const client = await connect(t);
  for (const card of readAllCards()) {
    if (card.kind !== Kind.RATTLE_LEMMAS || !card.copiedFrom) continue;

    const shown = await callTool<Guide>(client, ToolName.SHOW, { id: card.copiedFrom });
    assert.equal(shown.id, card.copiedFrom);
    assert.deepEqual(shown.instead, { id: card.id, imports: card.imports });
  }
});

test('a promotion is linked only to evidence for the same statement', () => {
  const { evidence, promoted, unrelated } = promotion();

  assert.throws(
    () => linkPromotions([evidence], [{ ...promoted, names: ['different'] }]),
    /definitions/,
  );

  linkPromotions([evidence], [unrelated]);
  assert.equal(evidence.library, undefined);

  linkPromotions([evidence], [promoted]);
  assert.equal(evidence.library, promoted.id);
});

test('the id of promoted evidence leads to the lemma and keeps the sources', async (t) => {
  const { evidence, promoted } = promotion();
  linkPromotions([evidence], [promoted]);
  const client = await connect(t, packageWith(t, [evidence, promoted]));

  const shown = await callTool<Guide>(client, ToolName.SHOW, { id: evidence.id });
  const { id, statement, sources } = evidence;
  assert.equal(shown.id, promoted.id);
  assert.deepEqual(shown.imports, promoted.imports);
  assert.deepEqual(shown.evidence, { id, statement, sources });

  const goal = { query: statement, as: QueryMode.GOAL };
  const { results } = await callTool<SearchReply>(client, ToolName.FIND, goal);
  assert.deepEqual(
    results.map((result) => result.id),
    [promoted.id],
  );
});

async function connect(t: TestContext, directory = ROOT): Promise<Client> {
  const client = new Client({ name: 'rattle-lemmas-test', version: '1.0.0' });
  t.after(() => client.close());
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ['--import', 'tsx', 'cli/cli.mts', Command.MCP],
      cwd: directory,
    }),
  );
  return client;
}

async function request(client: Client, tool: ToolName, args: object): Promise<CallToolResult> {
  return CallToolResultSchema.parse(await client.callTool({ name: tool, arguments: { ...args } }));
}

/** Calls a tool that must succeed, and checks that the text and the structure agree. */
async function callTool<Reply>(client: Client, tool: ToolName, args: object): Promise<Reply> {
  const { content, isError, structuredContent } = await request(client, tool, args);
  const [block] = content;
  assert.ok(block.type === 'text');
  assert.ok(!isError, block.text);
  assert.deepEqual(structuredContent, JSON.parse(block.text));
  return structuredContent as Reply;
}

function printed(command: Command, text: string): unknown {
  return JSON.parse(cli(command, '--json', text).stdout);
}

interface Promotion {
  readonly evidence: Family;

  /** A lemma of this library for the statement of the evidence. */
  readonly promoted: Registry;
  readonly unrelated: Registry;
}

function promotion(): Promotion {
  const cards = readAllCards();
  const family = cards.find(({ id }) => id === 'family.14');
  assert.ok(family && isFamily(family) && family.statement);
  const { library: _, ...evidence } = family;
  const { fingerprint, names, statement } = family;
  const unrelated = cards
    .filter((card) => card.kind === Kind.RATTLE_LEMMAS)
    .find((card) => card.fingerprint !== fingerprint);
  assert.ok(unrelated);

  const promoted = {
    ...unrelated,
    id: 'prelude.cond-false',
    name: 'cond-false',
    module: 'rattle_lemmas.Prelude',
    family: `harvest.${fingerprint}`,
    fingerprint,
    names,
    statement,
    imports: ['from rattle_lemmas.Prelude use cond-false'],
  };
  return { evidence, promoted, unrelated };
}

/** Copies the package with nothing but these cards in its index. */
function packageWith(t: TestContext, cards: (Family | Registry)[]): string {
  const directory = tempDir(t, 'registry-guide-');
  for (const path of ['cli', 'package.json', 'UPSTREAM', 'antt-project.json']) {
    cpSync(join(ROOT, path), join(directory, path), { recursive: true });
  }
  symlinkSync(join(ROOT, 'node_modules'), join(directory, 'node_modules'), 'dir');

  const index = join(directory, 'data/index');
  mkdirSync(index, { recursive: true });
  writeFileSync(join(directory, 'data/review-retirements.json'), '[]');
  for (const file of ['projects.json', 'reexports.json']) {
    cpSync(join(ROOT, 'data/index', file), join(index, file));
  }
  writeAreas(index, [['Prelude', cards.map((card) => ({ ...card, area: 'Prelude' }))]]);
  return directory;
}
