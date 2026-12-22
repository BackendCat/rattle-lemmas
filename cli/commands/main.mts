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
  const flag = word ? findFlag(word) : Flag.HELP;
  if (flag === Flag.VERSION) {
    console.log(TITLE);
    return;
  }

  const command = flag === Flag.HELP ? Command.HELP : readCommand(word);
  const options = command === Command.HELP ? undefined : readOptions(command, args);
  if (!options || options.help) {
    console.log(HELP);
    return;
  }

  switch (command) {
    case Command.FIND:
      return find(options);
    case Command.SHOW:
      return show(options);
    case Command.SETUP:
      return runSetup(options);
    case Command.MCP:
      return runServer(options);
    case Command.HELP: // Printed above.
  }
}

function readCommand(word: string | undefined): Command {
  const command = Object.values(Command).find((known) => known === word);
  if (!command) throw new UsageError(`Unknown command ${word}.`, true);
  return command;
}

// The next two load their module on demand, so that a search starts without them.

async function runSetup({ words, generated }: Options) {
  if (words.length !== 1) throw new UsageError('Give the path to a Rattle checkout.', true);

  const { setup } = await import('../setup/setup.mts');
  const problem = setup(words[0], generated);
  if (problem) throw new UsageError(problem);
}

async function runServer({ words }: Options) {
  if (words.length > 0) throw new UsageError('mcp takes no arguments.', true);

  const { serve } = await import('../mcp/server.mts');
  await serve();
}
