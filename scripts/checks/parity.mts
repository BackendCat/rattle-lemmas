/**
 * Compares the three ways to ask the installed package, the command line as text and as JSON
 * and the MCP server, for every id in the index.
 * @module
 */

import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { isTacticId, Kind, type Source } from '../../cli/catalog/card.mts';
import { Command } from '../../cli/commands/options.mts';
import { ToolName } from '../../cli/mcp/server.mts';
import { QueryMode } from '../../cli/query/query.mts';
import type { SearchReply } from '../../cli/search/reply.mts';
import type { SearchResult } from '../../cli/search/result.mts';
import { followUp } from '../../cli/show/shell.mts';
import type { Guide } from '../../cli/show/show.mts';
import { directionKind } from './literal.mts';

const USES_QUERIES = [
  'std.Option.get_or',
  'std.Nat.zero',
  'native.Int.Diff',
  'native.List.length native.List.take',
  'native.List.length leng',
  'native.List.take unknown.List.take',
];

/** More lemmas match these as well as the last one shown. */
const CROWDED_GOALS = ['neg (neg a) = a', 'a + b = b + a'];

/** What `find` and `show` say about a lemma in the same words. */
const SHARED_FIELDS = [
  'name',
  'id',
  'kind',
  'checked',
  'statement',
  'imports',
  'instead',
  'related',
  'evidence',
  'moduleParameters',
  'notice',
] as const;

/** Both ways to reach one installation. */
interface Installed {
  cli: (...args: string[]) => Promise<string>;
  client: Client;
}

export async function checkParity(directory: string, client: Client) {
  const dist = join(directory, 'dist');
  const { readIndex }: typeof import('../../cli/catalog/read-index.mts') = await import(
    join(dist, 'catalog/read-index.mjs')
  );
  const cards = readIndex();
  const installed = { cli: await batchCli(dist), client };
  for (const query of USES_QUERIES) {
    await checkUses(installed, query);
  }
  for (const goal of CROWDED_GOALS) {
    await checkCrowded(installed, goal);
  }

  const guides = new Map<string, Guide>();
  const kinds = new Map<string, string>();
  for (const { id } of cards) {
    const guide = await checkShow(installed, id);
    await checkFind(installed, id, guide);
    guides.set(id, guide);
    kinds.set(id, directionKind(guide));
  }

  console.log(guides.size, 'ids agree across CLI text, JSON and MCP');
  return { total: cards.length, passed: guides.size, kinds, guides };
}

/**
 * Run the installed CLI entry point repeatedly. Cache only its immutable
 * index and factories, as the stdio server does, never a query or reply.
 */
async function batchCli(dist: string): Promise<Installed['cli']> {
  const commands = pathToFileURL(join(dist, 'commands/')).href;
  const cli = pathToFileURL(join(dist, 'commands/main.mjs')).href;
  const factories = new Map([
    ['../catalog/read-index.mjs', ['readIndex']],
    ['../search/search.mjs', ['createSearch', 'installedPlanner']],
    ['../show/show.mjs', ['installedShow']],
  ]);
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      const names = factories.get(specifier);
      if (!context.parentURL?.startsWith(commands) || !names) {
        return next(specifier, context);
      }

      const url = JSON.stringify(new URL(specifier, cli).href);
      const code = [
        `import * as api from ${url}`,
        `export * from ${url}`,
        'function once(fn) { let value; return (...args) => value ??= fn(...args) }',
        ...names.map((name) => `export const ${name} = once(api.${name})`),
      ].join(';\n');
      return { url: `data:text/javascript,${encodeURIComponent(code)}`, shortCircuit: true };
    },
  });

  try {
    const { main }: typeof import('../../cli/commands/main.mts') = await import(cli);
    return async (...args) => {
      const lines: string[] = [];
      const log = console.log;
      try {
        console.log = (line) => lines.push(line);
        await main(args);
        assert.ok(!process.exitCode, args.join(' '));
        return lines.join('\n');
      } finally {
        console.log = log;
      }
    };
  } finally {
    hooks.deregister();
  }
}

async function checkUses(installed: Installed, query: string) {
  const args = [Command.FIND, '--as', QueryMode.USES, query];
  const { reply, text } = await agree<SearchReply>(installed, {
    text: args,
    json: [...args, '--json'],
    tool: ToolName.FIND,
    input: { query, as: QueryMode.USES },
  });

  assert.ok(reply.results.length, query);
  const notice = text.split('\n').find((line) => line.startsWith('None of these'));
  assert.equal(notice, reply.message, query);
  for (const result of reply.results) {
    checkResultText(text, result);
  }
}

async function checkCrowded(installed: Installed, goal: string) {
  const { reply, text } = await agree<SearchReply>(installed, {
    text: [Command.FIND, goal],
    json: [Command.FIND, '--json', goal],
    tool: ToolName.FIND,
    input: { query: goal },
  });

  assert.ok(reply.equalMatchesNotShown, goal);
  expectText(text, `Not shown: ${reply.equalMatchesNotShown} more`, goal);
  for (const result of reply.results) {
    checkResultText(text, result);
  }
}

async function checkShow(installed: Installed, id: string): Promise<Guide> {
  const { reply: guide, text } = await agree<Guide>(installed, {
    text: [Command.SHOW, '--', id],
    json: [Command.SHOW, '--json', '--', id],
    tool: ToolName.SHOW,
    input: { id },
  });

  assert.equal(guide.evidence?.id ?? guide.id, id);
  if (guide.kind === Kind.RATTLE) {
    assert.ok(text.split('\n').includes(`  ${guide.statement}`), id);
  }
  checkGuideText(text, guide);
  return guide;
}

async function checkFind(installed: Installed, id: string, guide: Guide) {
  const { reply, text } = await agree<SearchReply>(installed, {
    text: [Command.FIND, '--', id],
    json: [Command.FIND, '--json', '--', id],
    tool: ToolName.FIND,
    input: { query: id },
  });

  const [first] = reply.results;
  assert.equal(first.evidence?.id ?? first.id, id);
  for (const field of SHARED_FIELDS) {
    assert.deepEqual(first[field], guide[field], `${id} ${field}`);
  }
  assert.equal(reply.readAs, QueryMode.NAME, id);

  assert.ok(text.startsWith('Read as a lemma name.'), id);
  assert.equal(text.includes('Not shown: '), reply.equalMatchesNotShown !== undefined, id);
  for (const result of reply.results) {
    checkResultText(text, result);
  }
  const next = first.related ?? first.instead?.id ?? id;
  expectText(text, followUp(Command.SHOW, '--', next), id);
}

/** One question in the words of each interface. */
interface Question {
  text: string[];
  json: string[];
  tool: string;
  input: Record<string, string>;
}

/** Requires the same JSON from the command line and the MCP server. */
async function agree<Reply>({ cli, client }: Installed, question: Question) {
  const label = question.text.join(' ');
  const reply: Reply = JSON.parse(await cli(...question.json));
  const text = await cli(...question.text);
  const response = await client.callTool({ name: question.tool, arguments: question.input });
  assert.deepEqual(response.structuredContent, reply, label);
  assert.deepEqual(response.content, [{ type: 'text', text: JSON.stringify(reply) }], label);
  return { reply, text };
}

function checkResultText(text: string, result: SearchResult) {
  const { id, instead, moduleParameters } = result;
  checkSharedText(text, result);
  // Find points to a replacement tactic. Only show prints its dependencies.
  if (!(instead && isTacticId(instead.id))) {
    checkImportText(text, result);
  }
  if (moduleParameters) {
    expectText(text, `Needs module parameters ${moduleParameters}`, id);
  }
}

function checkGuideText(text: string, guide: Guide) {
  const { id, kind, statement, evidence, steps, sources } = guide;
  checkSharedText(text, guide);
  checkImportText(text, guide);
  if (guide.importFile) {
    expectText(text, guide.importFile, id);
  }
  if (guide.requires) {
    expectText(text, guide.requires, id);
  }
  if (steps.length > 0) {
    expectText(text, steps.join('\n'), id);
    const settings = text.match(/^Merge into antt-project.json\n(\{[\s\S]*?^\})/m);
    assert.ok(settings, id);
    assert.deepEqual(JSON.parse(settings[1]), guide.project, id);
  }

  if (sources.length > 0) {
    expectText(text, sourceLink(sources[0]), id);
  }
  if (evidence?.sources.length) {
    expectText(text, `Witness ${sourceLink(evidence.sources[0])}`, id);
  }
  if (guide.related) {
    expectText(text, followUp(Command.SHOW, '--', guide.related), id);
  }
  if (evidence && !evidence.application && evidence.statement !== statement) {
    expectText(text, evidence.statement ?? 'See the witness source.', id);
  }
  for (const [index, { copiedFrom, sources }] of guide.exampleSources.entries()) {
    if (!copiedFrom || kind === Kind.TACTIC) continue;
    expectText(text, `Example ${index + 1} from ${copiedFrom} ${sourceLink(sources[0])}`, id);
  }
}

/**
 * Text deliberately omits machine metadata and secondary sources. Compare
 * the facts it does publish, including complete files and ordered setup.
 */
function checkSharedText(text: string, lemma: Guide | SearchResult) {
  const { id, kind, checked, statement, notice, examples, evidence, instead } = lemma;
  let visibility = kind === Kind.RATTLE ? 'import' : 'no public import';
  if (kind === Kind.RATTLE_PRIVATE && notice) visibility = 'no standalone import';
  expectText(text, `${id}   ${kind}, ${checked ? 'checked' : visibility}`, id);
  if (kind !== Kind.TACTIC || examples.length === 0) {
    expectText(text, statement ?? 'See the source for the statement.', id);
  }
  if (notice) {
    expectText(text, notice, id);
  }
  if (instead) {
    expectText(text, `Use ${instead.id} instead.`, id);
    if (instead.statement) {
      expectText(text, instead.statement, id);
    }
  }
  if (evidence) {
    expectText(text, `Evidence from ${evidence.id}`, id);
    if (evidence.warning) {
      expectText(text, evidence.warning, id);
    }
    if (evidence.application) {
      expectText(text, evidence.application, id);
    }
  }
  for (const example of examples) {
    expectText(text, example, id);
  }
}

function checkImportText(text: string, { id, imports, instead }: Guide | SearchResult) {
  for (const line of instead?.imports ?? imports) {
    expectText(text, line, id);
  }
}

function expectText(text: string, expected: string, id: string) {
  assert.ok(text.includes(expected), `${id} missing ${expected}`);
}

/** Written out again, so that a wrong link in the output cannot also be the expected one. */
function sourceLink({ repo, commit, path, line }: Source): string {
  return `https://github.com/${repo}/blob/${commit}/${path}#L${line}`;
}
