import { Kind } from '../catalog/card.mts';
import { readIndex } from '../catalog/read-index.mts';
import { release } from '../paths.mts';
import {
  createPlanner,
  maxIdentifier,
  missing,
  modes,
  QueryMode,
  searchError,
} from '../query/plan.mts';
import { createSearch } from '../search/search.mts';
import type { fields } from '../show/output.mts';
import { followUp } from '../show/shell.mts';
import { installedShow, unknownId } from '../show/show.mts';

// Spelling, action, accepted context and help.
export const cli = [
  ['find', 'find', 'command', '<query>    search by goal, lemma name or definitions'],
  ['show', 'show', 'command', '<id>       imports, project settings, examples and sources'],
  ['setup', 'setup', 'command', '<path>    link the library to your Rattle checkout'],
  ['mcp', 'mcp', 'command', '            start the MCP server on stdio'],
  ['help', 'help', 'command', '           show this help'],
  [
    '--as',
    'mode',
    'find',
    `${modes.join('|')}   how to read the query, if the guess is wrong (find)`,
  ],
  ['--json', 'json', 'find show', '               print JSON (find, show)'],
  [
    '--generated',
    'generated',
    'setup',
    '<path>    core specs of a generated Rattle project (setup)',
  ],
  ['--help', 'help', '*', '               show this help'],
  ['-h', 'help', '*', '                   show this help'],
  ['--version', 'version', 'root', '            print the package version and Rattle revision'],
  ['--', 'literal', 'find show setup mcp', '                   treat remaining words literally'],
] as const;
function action(token: string, command?: string) {
  return cli.find(
    ([name, , scope]) =>
      name === token &&
      (scope === '*' ||
        (command ? scope.split(' ').includes(command) : scope === 'root' || scope === 'command')),
  )?.[1];
}
export const exits = ['found', 'nothing found', 'wrong input', 'cannot run'];
const title = `rattle-lemmas ${release.version} (Rattle ${release.rattle.slice(0, 7)})`;
const help =
  title +
  `
Find Rattle lemmas that are already proved and get the import or proof to paste.

${cli
  .filter(([, , scope]) => scope === 'command')
  .map(([name, , , text]) => `  ${followUp(name)} ${text}`)
  .join('\n')}

Examples
  ${followUp('find', '(xs : List A) -> length (reverse xs) = length xs')}
  ${followUp('find', 'drop_take_swap')}
  ${followUp('find', 'length', 'take')}

Options
${cli
  .filter(([, , scope]) => scope !== 'command')
  .map(([name, , , text]) => `  ${name} ${text}`)
  .join('\n')}

Exit codes: ${exits.map((text, code) => `${code} ${text}`).join(', ')}`;

type Printable = ReturnType<typeof fields> & {
  examples: string[];
  renamedFrom?: string;
  importFile?: string;
};

function format(item: Printable) {
  const { id, kind, checked, statement, imports, examples, instead, evidence, related } = item;
  const detail = 'steps' in item;
  const note = checked ? ', checked' : kind === Kind.RATTLE ? ', import' : ', no public import';
  const lines: string[] = [];
  if (item.renamedFrom) lines.push(`${item.renamedFrom} was renamed to ${id}.`);
  lines.push(`${id}   ${kind}${note}`);
  if (kind !== Kind.TACTIC || examples.length === 0) {
    lines.push(`  ${statement ?? 'See the source for the statement.'}`);
  }
  if (instead) {
    lines.push(`  Use ${instead.id} instead.`);
    if (instead.statement) lines.push(`  ${instead.statement}`);
  }
  if (related && detail) lines.push(`  Related proof: ${followUp('show', '--', related)}`);
  if (evidence) {
    lines.push(`  Evidence from ${evidence.id}${evidence.warning ? `. ${evidence.warning}` : ''}`);
    if (evidence.application) {
      lines.push('  Checked application');
    } else if (detail && evidence.statement !== statement) {
      lines.push(`  ${evidence.statement ?? 'See the witness source.'}`);
    }
  }
  const files = evidence?.application ? [evidence.application] : [...examples];
  const ready = instead?.imports ?? imports;
  if (detail) {
    if (item.importFile) {
      files.unshift(item.importFile);
    } else if (files.length === 0 && ready.length > 0) {
      files.push(ready.join('\n'));
    }
    for (const [i, file] of files.entries()) {
      lines.push(`\n${i ? 'Or save' : 'Save'} as src/Lib.antt in project Consumer`, file);
    }
  } else {
    if (files.length > 0) {
      lines.push(...files.map((text) => `\n${text}`));
    } else if (!instead?.id.startsWith('tactic.')) {
      lines.push(...ready.map((line) => `  ${line}`));
    }
    if (item.moduleParameters) lines.push(`  Needs module parameters ${item.moduleParameters}`);
  }
  return lines.join('\n');
}

function invalid(message: string, usage = false) {
  console.error(message);
  if (usage) console.error(help);
  process.exitCode = 2;
}

export async function main([token, ...args]: string[]) {
  const command = action(token);
  if (!token || command === 'help') return console.log(help);
  if (command === 'version') return console.log(title);
  if (!command) return invalid(`Unknown command ${token}.`, true);
  const words: string[] = [];
  let json = false;
  let generated: string | undefined;
  let as: QueryMode | undefined;
  for (let i = 0; i < args.length; i++) {
    const option = args[i];
    const flag = action(option, command);
    if (flag === 'help') return console.log(help);
    if (flag === 'literal') {
      words.push(...args.slice(i + 1));
      break;
    }
    if (flag === 'json') {
      json = true;
    } else if (flag === 'mode' && !as) {
      const mode = args[++i];
      as = modes.find((m) => m === mode);
      if (!as) return invalid('Choose goal, name or uses for --as.');
    } else if (flag === 'generated' && !generated) {
      generated = args[++i];
      if (!generated) return invalid('Give the generated core specs path.');
    } else if (/^--|^-[a-z]/i.test(option)) {
      return invalid(`Unknown option ${option}.`, true);
    } else {
      words.push(option);
    }
  }
  if (command === 'mcp') {
    if (words.length > 0) return invalid('mcp takes no arguments.', true);
    return (await import('../mcp/server.mts')).serve();
  }
  if (command === 'setup') {
    if (words.length !== 1) return invalid('Give the path to a Rattle checkout.', true);
    const { setup } = await import('../setup/setup.mts');
    const error = setup(words[0], generated);
    if (error) invalid(error);
    return;
  }
  const query = words.join(' ');
  if (command === 'show') {
    if (words.length !== 1 || !query.trim() || query.length > maxIdentifier) {
      return invalid('Give an id returned by find.');
    }
    const cards = readIndex();
    const item = installedShow(cards)(query);
    if (!item) return invalid(unknownId(query, createSearch(cards)));
    if (json) return console.log(JSON.stringify(item));
    console.log(format(item));
    if (item.requires) console.log(`\n${item.requires}`);
    if (item.steps.length > 0) {
      console.log(
        '\n' +
          item.steps.join('\n') +
          '\nMerge into antt-project.json\n' +
          JSON.stringify(item.project, null, 2),
      );
    }
    const link = (s: (typeof item.sources)[number]) =>
      `https://github.com/${s.repo}/blob/${s.commit}/${s.path}#L${s.line}`;
    if (item.sources.length > 0) console.log(link(item.sources[0]));
    if (item.evidence?.sources.length) console.log(`Witness ${link(item.evidence.sources[0])}`);
    for (const [i, credit] of item.exampleSources.entries()) {
      if (credit.copiedFrom && item.kind !== Kind.TACTIC) {
        console.log(`Example ${i + 1} from ${credit.copiedFrom} ${link(credit.sources[0])}`);
      }
    }
    return;
  }
  const error = searchError(query);
  if (error) return invalid(error, error === missing);
  const cards = readIndex();
  const input = createPlanner(cards)(query, as);
  const result = createSearch(cards)(input);
  const { results, readAs, message } = result;
  if (results.length === 0) process.exitCode = 1;
  if (json) return console.log(JSON.stringify(result));
  const label =
    readAs === QueryMode.GOAL
      ? 'a goal'
      : readAs === QueryMode.NAME
        ? 'a lemma name'
        : 'definitions';
  if (results.length === 0) return console.log(`Read as ${label}. ${message}`);
  console.log(`Read as ${label}. ${results.length} result${results.length === 1 ? '' : 's'}.\n`);
  if (message) console.log(`${message}\n`);
  console.log(results.map(format).join('\n\n'));
  const first = results[0];
  const labelForShow = first.related
    ? 'Related proof'
    : first.imports.length > 0 || first.instead
      ? 'Project settings'
      : 'Sources';
  const id = first.related ?? first.instead?.id ?? first.evidence?.id ?? first.id;
  console.log(`\n${labelForShow}: ${followUp('show', '--', id)}`);
  if (labelForShow !== 'Sources') {
    console.log('Compare the premises with your goal, then run antt check src');
  }
}
