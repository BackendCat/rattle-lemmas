import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createShow } from "./guide.mts";
import { checkout } from "./paths.mts";
import { readIndex } from "./query.mts";
import { prepareSpecs } from "./setup.mts";

test("the printed std project supports file and stream imports", t => {
  const cwd = mkdtempSync(join(tmpdir(), "std-consumer-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  symlinkSync(checkout, join(cwd, "rattle"));
  const show = createShow(readIndex());
  const items = ["Fs.did_open", "InMemory.slice_copied", "StreamsKnown.sent_keeps"]
    .map(id => show("Rattle.std.specs.Lemmas." + id)!);
  const { project } = items[0];
  prepareSpecs(join(cwd, project.mounts.Rattle), checkout);
  writeFileSync(join(cwd, "antt-project.json"), JSON.stringify({ name: "Consumer", ...project }));
  mkdirSync(join(cwd, "src"));
  writeFileSync(join(cwd, "src/Lib.antt"), items.flatMap(item => item.imports).join("\n") + "\n");
  const run = spawnSync(join(checkout, "antt/target/release/antt"), ["check", "--no-cache", "src"], { cwd, encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr + run.stdout);
});
