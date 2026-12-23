/**
 * The words that the command line accepts, the help that lists them, and the reader that
 * turns arguments into options.
 * @module
 */

import { RELEASE, shortCommit } from '../paths.mts';
import { UNKNOWN_MODE } from '../query/plan.mts';
import { isMode, MODES, type QueryMode } from '../query/query.mts';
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
  /** `-h` and `--help` are two spellings of one flag. */
  readonly spelling: string;

  readonly flag: Flag;
  readonly scopes: readonly (Command | Scope)[];
  readonly argument?: string;
  readonly about: string;
}

export const FLAGS: readonly FlagEntry[] = [
  {
    spelling: '--as',
    flag: Flag.MODE,
    scopes: [Command.FIND],
    argument: MODES.join('|'),
    about: 'how to read the query, if the guess is wrong (find)',
  },
  {
    spelling: '--json',
    flag: Flag.JSON,
    scopes: [Command.FIND, Command.SHOW],
    about: 'print JSON (find, show)',
  },
  {
    spelling: '--generated',
    flag: Flag.GENERATED,
    scopes: [Command.SETUP],
    argument: '<path>',
    about: 'core specs of a generated Rattle project (setup)',
  },
  { spelling: '--help', flag: Flag.HELP, scopes: [Scope.ANYWHERE], about: 'show this help' },
  { spelling: '-h', flag: Flag.HELP, scopes: [Scope.ANYWHERE], about: 'show this help' },
  {
    spelling: '--version',
    flag: Flag.VERSION,
    scopes: [Scope.ROOT],
    about: 'print the package version and Rattle revision',
  },
  {
    spelling: '--',
    flag: Flag.LITERAL,
    scopes: [Command.FIND, Command.SHOW, Command.SETUP, Command.MCP],
    about: 'treat remaining words literally',
  },
];

export const ExitCode = {
  FOUND: 0,
  NOTHING_FOUND: 1,
  WRONG_INPUT: 2,
  CANNOT_RUN: 3,
} as const;
export type ExitCode = (typeof ExitCode)[keyof typeof ExitCode];

export const EXIT_MEANINGS: Readonly<Record<ExitCode, string>> = {
  [ExitCode.FOUND]: 'found',
  [ExitCode.NOTHING_FOUND]: 'nothing found',
  [ExitCode.WRONG_INPUT]: 'wrong input',
  [ExitCode.CANNOT_RUN]: 'cannot run',
};

const EXIT_CODES = Object.entries(EXIT_MEANINGS).map(([code, meaning]) => `${code} ${meaning}`);

/** The width of the first column of the help. */
const COMMAND_WIDTH = 16;
const FLAG_WIDTH = 22;

export const TITLE = `rattle-lemmas ${RELEASE.version} (Rattle ${shortCommit(RELEASE.rattleCommit)})`;
export const HELP = `${TITLE}
Find Rattle lemmas that are already proved and get the import or proof to paste.

${COMMANDS.map((entry) => `  ${followUp()} ${helpLine(entry.name, entry, COMMAND_WIDTH)}`).join('\n')}

Examples
  ${followUp(Command.FIND, '(xs : List A) -> length (reverse xs) = length xs')}
  ${followUp(Command.FIND, 'drop_take_swap')}
  ${followUp(Command.FIND, 'length', 'take')}

Options
${FLAGS.map((entry) => `  ${helpLine(entry.spelling, entry, FLAG_WIDTH)}`).join('\n')}

Exit codes: ${EXIT_CODES.join(', ')}`;

function helpLine(
  word: string,
  { argument = '', about }: CommandEntry | FlagEntry,
  width: number,
): string {
  return `${word} ${argument}`.padEnd(width) + about;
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
        options.help = true;
        return options;

      case Flag.LITERAL:
        options.words.push(...args.slice(i + 1));
        return options;

      case Flag.JSON:
        options.json = true;
        break;

      case Flag.MODE:
        if (options.mode) throw unknownOption(argument);
        i++;
        options.mode = readMode(args[i]);
        break;

      case Flag.GENERATED:
        if (options.generated) throw unknownOption(argument);
        i++;
        options.generated = args[i];
        if (!options.generated) {
          throw new UsageError('Give the generated core specs path.');
        }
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
    ({ spelling, scopes }) =>
      spelling === word && (scopes.includes(Scope.ANYWHERE) || scopes.includes(scope)),
  );
  return entry?.flag;
}

function readMode(word: string | undefined): QueryMode {
  if (!isMode(word)) throw new UsageError(UNKNOWN_MODE);
  return word;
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
