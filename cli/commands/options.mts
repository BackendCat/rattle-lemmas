/**
 * The words that the command line accepts, the help that lists them, and the reader that
 * turns arguments into options.
 * @module
 */

import { RELEASE } from '../paths.mts';
import { MODES, type QueryMode, UNKNOWN_MODE } from '../query/plan.mts';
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

/** Where a flag is accepted, besides the commands that list it. */
export const Scope = { ANYWHERE: '*', ROOT: 'root' } as const;
export type Scope = (typeof Scope)[keyof typeof Scope];

/** A line of the help. */
interface CommandEntry {
  readonly name: Command;
  readonly argument?: string;
  readonly about: string;
}

export const COMMANDS: readonly CommandEntry[] = [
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
  /** The spelling, because `-h` and `--help` are one flag. */
  readonly name: string;

  readonly flag: Flag;
  readonly scopes: readonly (Command | Scope)[];
  readonly argument?: string;
  readonly about: string;
}

export const FLAGS: readonly FlagEntry[] = [
  {
    name: '--as',
    flag: Flag.MODE,
    scopes: [Command.FIND],
    argument: MODES.join('|'),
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
export type ExitCode = (typeof ExitCode)[keyof typeof ExitCode];

/** The meanings by exit code, as the help prints them. */
export const EXIT_MEANINGS = ['found', 'nothing found', 'wrong input', 'cannot run'];

export const TITLE = `rattle-lemmas ${RELEASE.version} (Rattle ${RELEASE.rattle.slice(0, 7)})`;
export const HELP = `${TITLE}
Find Rattle lemmas that are already proved and get the import or proof to paste.

${COMMANDS.map((entry) => `  ${followUp()} ${helpLine(entry, 16)}`).join('\n')}

Examples
  ${followUp('find', '(xs : List A) -> length (reverse xs) = length xs')}
  ${followUp('find', 'drop_take_swap')}
  ${followUp('find', 'length', 'take')}

Options
${FLAGS.map((entry) => `  ${helpLine(entry, 22)}`).join('\n')}

Exit codes: ${EXIT_MEANINGS.map((text, code) => `${code} ${text}`).join(', ')}`;

function helpLine({ name, argument = '', about }: CommandEntry | FlagEntry, width: number) {
  return `${name} ${argument}`.padEnd(width) + about;
}

export interface Options {
  /** Everything that is not a flag: the query, the id or the path. */
  readonly words: string[];

  json: boolean;
  help: boolean;
  mode?: QueryMode;

  /** The core specs of a generated project, for `setup`. */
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
      case Flag.VERSION: // Accepted only without a command.
      case undefined:
        if (/^--|^-[a-z]/i.test(argument)) throw unknownOption(argument);
        options.words.push(argument);
    }
  }
  return options;
}

/** Before a command only the flags for any place and for the root count. */
export function findFlag(word: string, command?: Command): Flag | undefined {
  const scope = command ?? Scope.ROOT;
  const entry = FLAGS.find(
    ({ name, scopes }) =>
      name === word && (scopes.includes(Scope.ANYWHERE) || scopes.includes(scope)),
  );
  return entry?.flag;
}

function readMode(word: string | undefined): QueryMode {
  const mode = MODES.find((known) => known === word);
  if (!mode) throw new UsageError(UNKNOWN_MODE);
  return mode;
}

function unknownOption(word: string): UsageError {
  return new UsageError(`Unknown option ${word}.`, true);
}

/** Wrong input. The message goes to stderr, without a stack. */
export class UsageError extends Error {
  readonly printsHelp: boolean;

  constructor(message: string, printsHelp = false) {
    super(message);
    this.printsHelp = printsHelp;
  }
}
