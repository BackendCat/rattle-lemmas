#!/usr/bin/env node
/**
 * The `rattle-lemmas` command. An old Node has to reach the version check, so everything that
 * needs newer syntax or a dependency is imported after it.
 * @module
 */

const OLDEST_NODE = 22;

/** `ExitCode.CANNOT_RUN` of `commands/options.mts`, which must not be loaded yet. */
const CANNOT_RUN = 3;

process.stdout.on('error', (error: NodeJS.ErrnoException) => {
  // `| head` closes the pipe once it has enough.
  if (error.code !== 'EPIPE') {
    fail(`Cannot write output. ${error.message}`);
  }
});

if (Number(process.versions.node.split('.')[0]) < OLDEST_NODE) {
  fail(`rattle-lemmas needs Node ${OLDEST_NODE} or newer. This is ${process.versions.node}.`);
} else {
  try {
    const { main } = await import('./commands/main.mts');
    await main(process.argv.slice(2));
  } catch (error) {
    fail(error instanceof Error ? error.message : String(error));
  }
}

function fail(message: string) {
  console.error(message);
  process.exitCode = CANNOT_RUN;
}
