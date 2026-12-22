import { release } from '../paths.mts';
import { modes, type QueryMode } from '../query/plan.mts';
import { followUp } from '../show/shell.mts';

export const Command = {
  FIND: 'find',
  SHOW: 'show',
  SETUP: 'setup',
  MCP: 'mcp',
  HELP: 'help',
} as const;
export type Command = (typeof Command)[keyof typeof Command];

export const Flag = {
  MODE: 'mode',
  JSON: 'json',
  GENERATED: 'generated',
  HELP: 'help',
  VERSION: 'version',
  LITERAL: 'literal',
} as const;
export type Flag = (typeof Flag)[keyof typeof Flag];

// Where a flag is accepted besides the commands it names.
export const Scope = { ANYWHERE: '*', ROOT: 'root' } as const;
export type Scope = (typeof Scope)[keyof typeof Scope];

interface CommandEntry {
  name: Command;
  argument?: string;
  about: string;
}

export const commands: CommandEntry[] = [
  {
    name: Command.FIND,
    argument: '<query>',
    about: 'search by goal, lemma name or definitions',
  },
  {
    name: Command.SHOW,
    argument: '<id>',
    about: 'imports, project settings, examples and sources',
  },
  {
    name: Command.SETUP,
    argument: '<path>',
    about: 'link the library to your Rattle checkout',
  },
  { name: Command.MCP, about: 'start the MCP server on stdio' },
  { name: Command.HELP, about: 'show this help' },
];

interface FlagEntry {
  name: string;
  flag: Flag;
  scopes: (Command | Scope)[];
  argument?: string;
  about: string;
}

export const flags: FlagEntry[] = [
  {
    name: '--as',
    flag: Flag.MODE,
    scopes: [Command.FIND],
    argument: modes.join('|'),
    about: 'how to read the query, if the guess is wrong (find)',
  },
  {
    name: '--json',
    flag: Flag.JSON,
    scopes: [Command.FIND, Command.SHOW],
    about: 'print JSON (find, show)',
  },
  {
    name: '--generated',
    flag: Flag.GENERATED,
    scopes: [Command.SETUP],
    argument: '<path>',
    about: 'core specs of a generated Rattle project (setup)',
  },
  { name: '--help', flag: Flag.HELP, scopes: [Scope.ANYWHERE], about: 'show this help' },
  { name: '-h', flag: Flag.HELP, scopes: [Scope.ANYWHERE], about: 'show this help' },
  {
    name: '--version',
    flag: Flag.VERSION,
    scopes: [Scope.ROOT],
    about: 'print the package version and Rattle revision',
  },
  {
    name: '--',
    flag: Flag.LITERAL,
    scopes: [Command.FIND, Command.SHOW, Command.SETUP, Command.MCP],
    about: 'treat remaining words literally',
  },
];

export const ExitCode = { FOUND: 0, NOTHING_FOUND: 1, WRONG_INPUT: 2, CANNOT_RUN: 3 } as const;
export const exits = ['found', 'nothing found', 'wrong input', 'cannot run'];

export const title = `rattle-lemmas ${release.version} (Rattle ${release.rattle.slice(0, 7)})`;
export const help = `${title}
Find Rattle lemmas that are already proved and get the import or proof to paste.

${commands.map((entry) => `  ${followUp()} ${helpLine(entry, 16)}`).join('\n')}

Examples
  ${followUp('find', '(xs : List A) -> length (reverse xs) = length xs')}
  ${followUp('find', 'drop_take_swap')}
  ${followUp('find', 'length', 'take')}

Options
${flags.map((entry) => `  ${helpLine(entry, 22)}`).join('\n')}

Exit codes: ${exits.map((text, code) => `${code} ${text}`).join(', ')}`;

function helpLine({ name, argument = '', about }: CommandEntry | FlagEntry, width: number) {
  return `${name} ${argument}`.padEnd(width) + about;
}

export interface Options {
  words: string[];
  json: boolean;
  help: boolean;
  mode?: QueryMode;
  generated?: string;
}

export function readOptions(command: Command, args: string[]): Options {
  const options: Options = { words: [], json: false, help: false };

  for (let i = 0; i < args.length; i++) {
    const argument = args[i];
    switch (findFlag(argument, command)) {
      case Flag.HELP:
        return { ...options, help: true };
      case Flag.LITERAL:
        options.words.push(...args.slice(i + 1));
        return options;
      case Flag.JSON:
        options.json = true;
        break;
      case Flag.MODE:
        if (options.mode) throw unknownOption(argument);
        options.mode = readMode(args[++i]);
        break;
      case Flag.GENERATED:
        if (options.generated) throw unknownOption(argument);
        options.generated = args[++i];
        if (!options.generated) throw new UsageError('Give the generated core specs path.');
        break;
      default:
        if (/^--|^-[a-z]/i.test(argument)) throw unknownOption(argument);
        options.words.push(argument);
    }
  }

  return options;
}

export function findFlag(token: string, command?: Command) {
  const scopes = [Scope.ANYWHERE, command ?? Scope.ROOT];
  return flags.find((entry) => entry.name === token && scopes.some((s) => entry.scopes.includes(s)))
    ?.flag;
}

function readMode(value: string | undefined): QueryMode {
  const mode = modes.find((known) => known === value);
  if (!mode) throw new UsageError('Choose goal, name or uses for --as.');
  return mode;
}

function unknownOption(option: string) {
  return new UsageError(`Unknown option ${option}.`, { printHelp: true });
}

export class UsageError extends Error {
  readonly printHelp: boolean;

  constructor(message: string, { printHelp = false } = {}) {
    super(message);
    this.printHelp = printHelp;
  }
}
