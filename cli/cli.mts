#!/usr/bin/env node
// Keep startup independent of the syntax and runtime APIs used by dependencies.
if (Number(process.versions.node.split(".")[0]) < 22) {
  console.error("rattle-lemmas needs Node 22 or newer. This is " + process.versions.node + ".");
  process.exitCode = 3;
} else {
  try {
    const { main } = await import("./commands/main.mts");
    await main(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 3;
  }
}
