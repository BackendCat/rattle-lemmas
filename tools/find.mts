process.argv.splice(2, 0, "find");
await import("./cli.mts");
