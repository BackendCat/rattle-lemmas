import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { harvest } from "./harvest.mts";
import { checkLibrary } from "./check.mts";
import { checkout, readJson, root } from "./paths.mts";

// Crate specs refer to each other through Rattle.<crate>.specs. Preserve
// those qualified names, even for references within the same crate.
export function mountSpecs(directory: string, crates = ["core", "alloc", "std"], directoryRoot = checkout) {
  const logic = join(directoryRoot, "rattle/logic");
  const generated = join(logic, "generated");
  const config = readJson<{ mounts: Record<string, string> }>(join(generated, "antt-project.json"));
  const mounts = Object.fromEntries(Object.entries(config.mounts).map(([key, path]) => [key, resolve(generated, path)]));
  mounts.RattleGenerated = generated;
  mounts.RattleTypes = join(logic, "types");
  const project = { name: "Rattle", mounts, "native-extensions": ["nat", "char", "string"] };
  mkdirSync(join(directory, "src"), { recursive: true });
  writeFileSync(join(directory, "antt-project.json"), JSON.stringify(project));
  writeFileSync(join(directory, "src/Lib.antt"), crates.map(c => "pub mod " + c + "\n").join(""));
  for (const crate of crates) {
    const target = join(directory, "src", crate);
    writeFileSync(target + ".antt", "pub mod specs\n");
    cpSync(join(directoryRoot, "rattle/library", crate, "specs"), join(target, "specs"),
      { recursive: true, dereference: true });
  }
  return project;
}

// One file per goal. No other answer is in scope, even in a batch.
export function checkAnswers(modules: Map<string, string>, registry: boolean, library = root) {
  if (!modules.size) return;
  const directory = mkdtempSync(join(tmpdir(), "lemma-answers-"));
  try {
    const specs = join(directory, "specs");
    const project = mountSpecs(specs);
    const mounts = { ...project.mounts, Rattle: specs, ...(registry && { rattle_lemmas: library }) };
    const scratch = { ...project, name: "Scratch", mounts };
    writeFileSync(join(directory, "antt-project.json"), JSON.stringify(scratch));
    mkdirSync(join(directory, "src"));
    const names = [...modules.keys()];
    writeFileSync(join(directory, "src/Lib.antt"), names.map(name => "pub mod " + name + "\n").join(""));
    for (const [name, text] of modules) writeFileSync(join(directory, "src", name + ".antt"), text);
    const declared = checkLibrary(directory);
    for (const [name, text] of modules) {
      if (!declared["Scratch." + name]?.includes(harvest(text)[0].name)) throw new Error("Missing checked goal " + name);
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
