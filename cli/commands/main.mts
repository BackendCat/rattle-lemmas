/**
 * The command line. `main` reads the command and its options and calls the one function that
 * does the work. Start here to follow what `find` or `show` does.
 * @module
 */

import { find } from './find.mts';
import {
  Command,
  ExitCode,
  Flag,
  findFlag,
  HELP,
  type Options,
  readOptions,
  TITLE,
  UsageError,
} from './options.mts';
import { show } from './show.mts';

const HANDLERS: Record<Command, (options: Options) => void | Promise<void>> = {
  [Command.FIND]: find,
  [Command.SHOW]: show,
  [Command.SETUP]: runSetup,
  [Command.MCP]: runServer,
  [Command.HELP]: () => console.log(HELP),
};

export async function main([word, ...args]: string[]) {
  try {
    await run(word, args);
  } catch (error) {
    if (!(error instanceof UsageError)) throw error;
    console.error(error.message);
    if (error.printsHelp) {
      console.error(HELP);
    }
    process.exitCode = ExitCode.WRONG_INPUT;
  }
}

async function run(word: string | undefined, args: string[]) {
  if (word && findFlag(word) === Flag.VERSION) {
    console.log(TITLE);
    return;
  }

  const command = readCommand(word);
  const options = readOptions(command, args);
  await HANDLERS[options.help ? Command.HELP : command](options);
}

/** No words at all and `--help` in place of a command mean the command `help`. */
function readCommand(word: string | undefined): Command {
  if (word === undefined || findFlag(word) === Flag.HELP) return Command.HELP;
  if (word === '') throw new UsageError('Empty command. Omit it for help.', true);

  const command = Object.values(Command).find((known) => known === word);
  if (!command) throw new UsageError(`Unknown command ${word}.`, true);
  return command;
}

// The next two load their module on demand, so that a search starts without them.

async function runSetup({ words, generated }: Options) {
  if (words.length !== 1) {
    throw new UsageError('Give the path to a Rattle checkout.', true);
  }
  const { setup } = await import('../setup/setup.mts');
  const problem = setup(words[0], generated);
  if (problem) throw new UsageError(problem);
}

async function runServer({ words }: Options) {
  if (words.length > 0) {
    throw new UsageError('mcp takes no arguments.', true);
  }
  const { serve } = await import('../mcp/server.mts');
  await serve();
}
