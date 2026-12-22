import { find } from './find.mts';
import {
  Command,
  commands,
  ExitCode,
  Flag,
  findFlag,
  help,
  type Options,
  readOptions,
  title,
  UsageError,
} from './options.mts';
import { show } from './show.mts';

export async function main([token, ...args]: string[]) {
  try {
    await run(token, args);
  } catch (error) {
    if (!(error instanceof UsageError)) throw error;
    console.error(error.message);
    if (error.printHelp) console.error(help);
    process.exitCode = ExitCode.WRONG_INPUT;
  }
}

async function run(token: string | undefined, args: string[]) {
  const flag = token ? findFlag(token) : Flag.HELP;
  if (flag === Flag.HELP) return console.log(help);
  if (flag === Flag.VERSION) return console.log(title);

  const command = commands.find(({ name }) => name === token)?.name;
  if (!command) throw new UsageError(`Unknown command ${token}.`, { printHelp: true });
  if (command === Command.HELP) return console.log(help);

  const options = readOptions(command, args);
  if (options.help) return console.log(help);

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

// Search never loads the setup and server modules, which keeps it quick.
async function setup({ words, generated }: Options) {
  if (words.length !== 1) {
    throw new UsageError('Give the path to a Rattle checkout.', { printHelp: true });
  }
  const { setup } = await import('../setup/setup.mts');
  const problem = setup(words[0], generated);
  if (problem) throw new UsageError(problem);
}

async function serve({ words }: Options) {
  if (words.length > 0) throw new UsageError('mcp takes no arguments.', { printHelp: true });
  const server = await import('../mcp/server.mts');
  await server.serve();
}
