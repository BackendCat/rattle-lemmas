/**
 * The command line. `main` reads the command and its options and calls the one function that
 * does the work. Start here to follow what `find` or `show` does.
 * @module
 */

import { find } from './find.mts';
import {
  COMMANDS,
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
  if (flag === Flag.HELP) return console.log(HELP);
  if (flag === Flag.VERSION) return console.log(TITLE);

  const command = COMMANDS.find(({ name }) => name === word)?.name;
  if (!command) throw new UsageError(`Unknown command ${word}.`, true);
  if (command === Command.HELP) return console.log(HELP);

  const options = readOptions(command, args);
  if (options.help) return console.log(HELP);

  switch (command) {
    case Command.FIND:
      return find(options);
    case Command.SHOW:
      return show(options);
    case Command.SETUP:
      return setup(options);
    case Command.MCP:
      return serve(options);
  }
}

// The next two load their module on demand, so that a search starts without them.

async function setup({ words, generated }: Options) {
  if (words.length !== 1) throw new UsageError('Give the path to a Rattle checkout.', true);

  const { setup } = await import('../setup/setup.mts');
  const problem = setup(words[0], generated);
  if (problem) throw new UsageError(problem);
}

async function serve({ words }: Options) {
  if (words.length > 0) throw new UsageError('mcp takes no arguments.', true);

  const { serve } = await import('../mcp/server.mts');
  await serve();
}
