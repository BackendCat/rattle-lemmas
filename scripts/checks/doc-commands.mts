/**
 * Runs the commands, MCP requests and AnTT files that the installed README, USING and skill
 * show to users.
 * @module
 */

import assert from 'node:assert/strict';
import { copyFileSync, cpSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { readIndex } from '../../cli/catalog/read-index.mts';
import type { ExitCode } from '../../cli/commands/options.mts';
import { ToolName } from '../../cli/mcp/server.mts';
import { QueryMode } from '../../cli/query/query.mts';
import type { SearchReply } from '../../cli/search/reply.mts';
import { MatchLabel } from '../../cli/search/result.mts';
import { shell } from '../../cli/show/shell.mts';
import { STANDARD_MOUNTS } from '../shared/antt.mts';

/** Runs a shell command, requires its exit code and returns what it printed for the user. */
export type Run = (command: string, status?: ExitCode) => Promise<string>;

interface McpRequest {
  tool: string;
  input: { id?: string };
}

export async function checkDocs(cwd: string, env: Record<string, string>, run: Run) {
  const library = join(cwd, 'node_modules/rattle-lemmas');
  const read = (file: string) => readFileSync(join(library, file), 'utf8');
  const using = read('docs/USING.md');
  const guides = [read('README.md'), using, read('skill/SKILL.md')];
  const files = [...using.matchAll(/^```antt\n([\s\S]*?)^```$/gm)].map(([, text]) => text);
  const [copied, packaged, ...parameterized] = files;
  prepareProject(cwd, library, copied);

  const examples = guides.flatMap(commands);
  writeFileSync(
    join(cwd, 'goal.txt'),
    ['A : Type 0', 'xs : List A', '⊢ length (reverse xs) ≡ length xs'].join('\n'),
  );
  const requests = guides.flatMap(mcpRequests);

  let requested = 0;
  let passed = 0;
  let id = '';
  for (const example of examples) {
    assert.ok(!example.includes('<id>') || id, example);
    const command = example.replace('<id>', shell(id));
    console.log('Documentation:', command);

    if (command.endsWith(' rattle-lemmas mcp')) {
      requested += await checkRequests(command, requests, cwd, env);
    } else {
      const output = await run(command);
      if (command.includes(' rattle-lemmas find ')) {
        requireFit(JSON.parse(await run(`${command} --json`)), command);
        id = firstId(output);
      }
      if (command.endsWith(' setup rattle')) {
        const settings = JSON.parse(output.slice(output.indexOf('{')));
        // Keep the copied module declared alongside the package example.
        writeProject(cwd, settings, `pub mod Slice\n${packaged}`);
      }
    }
    passed++;
  }

  assert.ok(examples.length > 0 && passed === examples.length);
  assert.equal(requested, requests.length);

  // The parameterized file has its own project name and header.
  renameSync(join(cwd, 'src/Slice.antt'), join(cwd, 'Slice.antt'));
  for (const text of parameterized) {
    const name = text.match(/^mod (\S+) /m)?.[1];
    assert.ok(name, text);
    writeProject(cwd, { mounts: STANDARD_MOUNTS, name }, text);
    await run('antt check src');
  }

  console.log(
    `Documented commands: ${passed} passed, ${requested} MCP requests, ${files.length} AnTT files`,
  );
  return { total: examples.length, passed };
}

/** The state that the guides start from: a copied module and a generated core project. */
function prepareProject(cwd: string, library: string, text: string) {
  mkdirSync(join(cwd, 'src'));
  copyFileSync(join(library, 'src/Slice.antt'), join(cwd, 'src/Slice.antt'));
  writeProject(cwd, { mounts: STANDARD_MOUNTS, 'native-extensions': ['nat'] }, text);

  const core = join(cwd, 'path/to/core/specs');
  const settings = { name: 'Core', mounts: STANDARD_MOUNTS };
  cpSync(join(library, 'src/Vendor/Rattle/core/specs'), join(core, 'src'), { recursive: true });
  writeFileSync(join(core, 'antt-project.json'), JSON.stringify(settings));
}

function writeProject(cwd: string, settings: object, text: string) {
  writeFileSync(join(cwd, 'antt-project.json'), JSON.stringify({ name: 'app', ...settings }));
  writeFileSync(join(cwd, 'src/Lib.antt'), text);
}

/**
 * Shell examples and inline invocations, in reading order. Bazel's bash
 * walkthrough needs a separate compiler. Never modify a client registration.
 */
export function commands(markdown: string) {
  const lines: string[] = [];
  for (const [, language, block, inline] of markdown.matchAll(
    /^```(\w*)\n([\s\S]*?)^```$|`([^`\n]+)`/gm,
  )) {
    if (
      language === 'sh' ||
      (language === 'bash' && block.startsWith('npx -y rattle-lemmas find '))
    ) {
      for (const line of block.trim().split('\n')) {
        if (line.startsWith('claude mcp add ')) continue;
        lines.push(line);
      }
    } else if (inline && /^(npx|antt|npm|git) /.test(inline) && inline !== 'npm ci') {
      lines.push(inline);
    }
  }
  return lines;
}

function mcpRequests(markdown: string): McpRequest[] {
  const requests = markdown.matchAll(/`(find_lemma|show_lemma)`(?: with | \| )`(\{[^\n`]+\})`/g);
  return [...requests].map(([, tool, input]) => ({ tool, input: JSON.parse(input) }));
}

/**
 * A documented query has to be spelled right. A misspelled one still finds something: a part
 * of the name, or lemmas about the words that are left.
 */
export function requireFit({ readAs, results, message }: SearchReply, query: string) {
  const [first] = results;
  assert.ok(first && !message, `${query} ${message}`);
  if (readAs === QueryMode.GOAL) {
    assert.notEqual(first.match, MatchLabel.USES, query);
  }
  if (readAs === QueryMode.NAME) {
    const request = query.startsWith('{')
      ? JSON.parse(query).query
      : query.replace(/^.*?\bfind /, '');
    const matches = (text: string) =>
      [text, shell(text), `'${text}'`, `"${text}"`].includes(request);
    if (matches(first.name) || matches(first.id)) return;
    const card = readIndex().find(({ id }) => id === first.id);
    assert.ok(card && 'phrases' in card && card.phrases?.some(matches), query);
  }
}

function firstId(output: string): string {
  const id = output.match(/^([^\s]+) {3}[^,]+,/m)?.[1];
  assert.ok(id, output);
  return id;
}

/** Sends the requests to the documented server and returns how many it answered. */
async function checkRequests(
  command: string,
  requests: McpRequest[],
  cwd: string,
  env: Record<string, string>,
): Promise<number> {
  const client = new Client({ name: 'docs', version: '1' });
  let answered = 0;
  try {
    await client.connect(
      new StdioClientTransport({ command: 'sh', args: ['-c', `exec ${command}`], cwd, env }),
    );
    const { tools } = await client.listTools();
    assert.ok(tools.some((tool) => tool.name === ToolName.SHOW));
    assert.ok(requests.length);

    for (const { tool, input } of requests) {
      const label = JSON.stringify(input);
      const response = await client.callTool({ name: tool, arguments: input });
      assert.ok(!response.isError && response.structuredContent, label);
      if (tool === ToolName.FIND) {
        requireFit(response.structuredContent as unknown as SearchReply, label);
      } else {
        assert.equal((response.structuredContent as { id?: string }).id, input.id);
      }
      answered++;
    }
  } finally {
    await client.close();
  }

  return answered;
}
