import assert from 'node:assert/strict';
import { copyFileSync, cpSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { ToolName } from '../../cli/mcp/server.mts';
import { CHECKOUT } from '../../cli/paths.mts';
import { shell } from '../../cli/show/shell.mts';

// Shell examples and inline invocations, in reading order. Bazel's bash
// walkthrough needs a separate compiler. Never modify a client registration.
export function commands(markdown: string) {
  const lines: string[] = [];
  for (const [, language, block, inline] of markdown.matchAll(
    /^```(\w*)\n([\s\S]*?)^```$|`([^`\n]+)`/gm,
  )) {
    if (language === 'sh') {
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

export async function checkDocs(
  cwd: string,
  env: Record<string, string>,
  run: (command: string) => Promise<string>,
) {
  const library = join(cwd, 'node_modules/rattle-lemmas');
  const read = (file: string) => readFileSync(join(library, file), 'utf8');
  const guides = [read('README.md'), read('docs/USING.md'), read('skill/SKILL.md')];
  const using = guides[1];
  const snippets = [...using.matchAll(/^```antt\n([\s\S]*?)^```$/gm)].map((match) => match[1]);
  const src = join(cwd, 'src');
  mkdirSync(src);
  const std = join(CHECKOUT, 'antt/lib');
  const mounts = { std, native: join(std, 'native') };
  function project(settings: object, text: string) {
    writeFileSync(join(cwd, 'antt-project.json'), JSON.stringify({ name: 'app', ...settings }));
    writeFileSync(join(src, 'Lib.antt'), text);
  }
  copyFileSync(join(library, 'src/Slice.antt'), join(src, 'Slice.antt'));
  project({ mounts, 'native-extensions': ['nat'] }, snippets[0]);
  const core = join(cwd, 'path/to/core/specs');
  cpSync(join(library, 'src/Vendor/Rattle/core/specs'), join(core, 'src'), { recursive: true });
  writeFileSync(join(core, 'antt-project.json'), JSON.stringify({ name: 'Core', mounts }));

  const examples = guides.flatMap(commands);
  const requests = guides.flatMap((guide) => [
    ...guide.matchAll(/`(find_lemma|show_lemma)`(?: with | \| )`(\{[^\n`]+\})`/g),
  ]);
  let calls = 0;
  let id = '';
  let passed = 0;
  for (const example of examples) {
    assert.ok(!example.includes('<id>') || id, example);
    const command = example.replace('<id>', shell(id));
    console.log('Documentation:', command);
    if (command.endsWith(' rattle-lemmas mcp')) {
      const client = new Client({ name: 'docs', version: '1' });
      try {
        await client.connect(
          new StdioClientTransport({ command: 'sh', args: ['-c', `exec ${command}`], cwd, env }),
        );
        assert.ok((await client.listTools()).tools.some((tool) => tool.name === ToolName.SHOW));
        assert.ok(requests.length);
        for (const [, name, args] of requests) {
          const response = await client.callTool({ name, arguments: JSON.parse(args) });
          assert.ok(!response.isError && response.structuredContent, args);
          const data = response.structuredContent as { results?: unknown[]; id?: string };
          if (name === ToolName.FIND) {
            assert.ok(data.results?.length, args);
          } else {
            assert.equal(data.id, JSON.parse(args).id);
          }
          calls++;
        }
      } finally {
        await client.close();
      }
    } else {
      const output = await run(command);
      if (command.includes(' rattle-lemmas find ')) {
        const first = output.match(/^([^\s]+) {3}[^,]+,/m);
        assert.ok(first, output);
        id = first[1];
      }
      if (command.endsWith(' setup rattle')) {
        const settings = JSON.parse(output.slice(output.indexOf('{')));
        // Keep the copied module declared alongside the package example.
        project(settings, `pub mod Slice\n${snippets[1]}`);
      }
    }
    passed++;
  }
  assert.ok(examples.length > 0 && passed === examples.length);
  assert.equal(calls, requests.length);
  // The parameterized file has its own project name and header.
  renameSync(join(src, 'Slice.antt'), join(cwd, 'Slice.antt'));
  for (const snippet of snippets.slice(2)) {
    const name = snippet.match(/^mod (\S+) /m)?.[1];
    assert.ok(name, snippet);
    project({ mounts, name }, snippet);
    await run('antt check src');
  }
  console.log(
    'Documented commands:',
    passed,
    'passed,',
    calls,
    'MCP requests,',
    snippets.length,
    'AnTT files',
  );
  return { total: examples.length, passed };
}
