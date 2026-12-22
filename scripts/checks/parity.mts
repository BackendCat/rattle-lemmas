import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { Kind, type Source } from '../../cli/catalog/card.mts';
import type { createSearch } from '../../cli/search/search.mts';
import { followUp } from '../../cli/show/shell.mts';
import type { createShow } from '../../cli/show/show.mts';
import { directionKind } from './literal.mts';

// Run the installed CLI entry point repeatedly. Cache only its immutable
// index and factories, as the stdio server does, never a query or reply.
async function batchCli(dist: string) {
  const commands = pathToFileURL(join(dist, 'commands/')).href;
  const cli = pathToFileURL(join(dist, 'commands/main.mjs')).href;
  const factories = new Map([
    ['../catalog/read-index.mjs', ['readIndex']],
    ['../search/search.mjs', ['createSearch']],
    ['../show/show.mjs', ['installedShow']],
    ['../query/plan.mjs', ['createPlanner']],
  ]);
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      const names = factories.get(specifier);
      if (!context.parentURL?.startsWith(commands) || !names) return next(specifier, context);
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
    return async (...args: string[]) => {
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

export type Guide = NonNullable<ReturnType<ReturnType<typeof createShow>>>;
type Search = ReturnType<ReturnType<typeof createSearch>>;

function link(s: Source) {
  return `https://github.com/${s.repo}/blob/${s.commit}/${s.path}#L${s.line}`;
}

// Text deliberately omits machine metadata and secondary sources. Compare
// the facts it does publish, including complete files and ordered setup.
function checkText(text: string, item: Guide | Search['results'][number]) {
  const { id, kind, checked, statement, examples, imports, evidence, instead } = item;
  function contains(value: string) {
    assert.ok(text.includes(value), `${id} missing ${value}`);
  }
  const note = checked ? 'checked' : kind === Kind.RATTLE ? 'import' : 'no public import';
  contains(`${id}   ${kind}, ${note}`);
  if (kind !== Kind.TACTIC || examples.length === 0) {
    contains(statement ?? 'See the source for the statement.');
  }
  if (instead) {
    contains(`Use ${instead.id} instead.`);
    if (instead.statement) contains(instead.statement);
  }
  if (evidence) {
    contains(`Evidence from ${evidence.id}`);
    if (evidence.warning) contains(evidence.warning);
    if (evidence.application) contains(evidence.application);
  }
  for (const example of examples) contains(example);
  // Find points to a replacement tactic. Only show prints its dependencies.
  if ('steps' in item || !instead?.id.startsWith('tactic.')) {
    for (const line of instead?.imports ?? imports) contains(line);
  }
  if ('steps' in item) {
    if (item.importFile) contains(item.importFile);
    if (item.requires) contains(item.requires);
    if (item.steps.length > 0) {
      contains(item.steps.join('\n'));
      const project = text.match(/^Merge into antt-project.json\n(\{[\s\S]*?^\})/m);
      assert.ok(project, id);
      assert.deepEqual(JSON.parse(project[1]), item.project, id);
    }
    if (item.sources.length > 0) contains(link(item.sources[0]));
    if (evidence?.sources.length) contains(`Witness ${link(evidence.sources[0])}`);
    if (item.related) contains(followUp('show', '--', item.related));
    if (evidence && !evidence.application && evidence.statement !== statement) {
      contains(evidence.statement ?? 'See the witness source.');
    }
    for (const [i, credit] of item.exampleSources.entries()) {
      if (credit.copiedFrom && kind !== Kind.TACTIC) {
        contains(`Example ${i + 1} from ${credit.copiedFrom} ${link(credit.sources[0])}`);
      }
    }
  } else if (item.moduleParameters) {
    contains(`Needs module parameters ${item.moduleParameters}`);
  }
}

export async function checkParity(installed: string, client: Client) {
  const dist = join(installed, 'dist');
  const { readIndex }: typeof import('../../cli/catalog/read-index.mts') = await import(
    join(dist, 'catalog/read-index.mjs')
  );
  const cards = readIndex();
  const cli = await batchCli(dist);
  for (const query of [
    'std.Option.get_or',
    'std.Nat.zero',
    'native.Int.Diff',
    'native.List.length native.List.take',
    'native.List.length leng',
    'native.List.take unknown.List.take',
  ]) {
    const args = ['find', '--as', 'uses', query];
    const payload: Search = JSON.parse(await cli(...args, '--json'));
    const text = await cli(...args);
    const response = await client.callTool({
      name: 'find_lemma',
      arguments: { query, as: 'uses' },
    });
    assert.deepEqual(response.structuredContent, payload, query);
    assert.deepEqual(response.content, [{ type: 'text', text: JSON.stringify(payload) }], query);
    assert.ok(payload.results.length, query);
    assert.equal(
      text.split('\n').find((line) => line.startsWith('None of these')),
      payload.message,
      query,
    );
    for (const item of payload.results) checkText(text, item);
  }
  const guides = new Map<string, Guide>();
  const kinds = new Map<string, string>();
  let passed = 0;
  for (const { id } of cards) {
    let guide: Guide | undefined;
    for (const command of ['show', 'find'] as const) {
      const payload = JSON.parse(await cli(command, '--json', '--', id));
      const text = await cli(command, '--', id);
      const response = await client.callTool({
        name: `${command}_lemma`,
        arguments: command === 'show' ? { id } : { query: id },
      });
      assert.deepEqual(response.structuredContent, payload, `${command} ${id}`);
      assert.deepEqual(response.content, [{ type: 'text', text: JSON.stringify(payload) }], id);
      if (command === 'show') {
        assert.equal(payload.evidence?.id ?? payload.id, id);
        guide = payload;
        guides.set(id, payload);
        if (payload.kind === Kind.RATTLE) {
          assert.ok(text.split('\n').includes(`  ${payload.statement}`), id);
        }
        checkText(text, payload);
      } else {
        const result: Search = payload;
        const [first] = result.results;
        assert.equal(first.evidence?.id ?? first.id, id);
        assert.ok(guide);
        kinds.set(id, directionKind(guide));
        for (const key of [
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
        ] as const) {
          assert.deepEqual(first[key], guide[key], `${id} ${key}`);
        }
        assert.equal(result.readAs, 'name', id);
        assert.ok(text.startsWith('Read as a lemma name.'), id);
        for (const item of result.results) checkText(text, item);
        assert.ok(
          text.includes(followUp('show', '--', first.related ?? first.instead?.id ?? id)),
          id,
        );
      }
    }
    passed++;
  }
  console.log(passed, 'ids agree across CLI text, JSON and MCP');
  return { total: cards.length, passed, kinds, guides };
}
