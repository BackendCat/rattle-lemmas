import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, symlinkSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { extractCore, vendor, verifyVendor } from "./core.mts";
import { checkout, installedLibrary, root, upstream, checkoutError, readJson } from "./paths.mts";

import { mountSpecs } from "./answer-project.mts";

export function prepareSpecs(specs: string, directory: string) {
  const crates = readdirSync(join(directory, "rattle/library")).filter(c => c !== "third_party");
  const project = mountSpecs(specs, crates, directory);
  // Match rattle/reference/mounts/generate.sh for the one extracted enum
  // used by System.Io.Seeking and Buffers. Reject changes to its layout.
  const source = readFileSync(join(directory, "rattle/library/std/src/io/seek.rt"), "utf8");
  const fields = source.match(/^pub enum SeekFrom \{\n([^}]+)\}/m)?.[1].trim().split(/\n\s*/);
  if (fields?.join(" ") !== "Start(u64), End(i64), Current(i64),") throw new Error("Review std SeekFrom");
  const std = join(specs, "src/std");
  writeFileSync(std + ".antt", "pub mod specs\npub mod types\n");
  writeFileSync(join(std, "types.antt"), [
    "from Prim.Native.Nat use \u2115", "from RattleIntegers.Integer use \u2124",
    "pub data io-seek-SeekFrom : Type 0 where",
    ...fields.map(field => "  " + field.split("(")[0] + " : " +
      (field.includes("u64") ? "\u2115" : "\u2124") + " \u2192 io-seek-SeekFrom"), "",
  ].join("\n"));
  // The spec tree has dependencies beyond those of the answer projects.
  const logic = join(directory, "rattle/logic");
  for (const path of ["checker", "floats", "linux/descriptors", "reordering"]) {
    const directory = join(logic, path);
    const config = readJson<{ name: string; mounts: Record<string, string> }>(join(directory, "antt-project.json"));
    project.mounts[config.name] = directory;
    for (const [name, relative] of Object.entries(config.mounts)) project.mounts[name] = join(directory, relative);
  }
  writeFileSync(join(specs, "antt-project.json"), JSON.stringify(project));
  return project;
}

export function setup(path = checkout, generated?: string, consumer = true) {
  const error = checkoutError(path);
  if (error) return error;
  if (generated && !existsSync(join(generated, "antt-project.json"))) return generated + " is not a core specs project.";
  const directory = realpathSync(path);
  verifyVendor(vendor, extractCore(directory));
  const cache = join(root, ".cache");
  mkdirSync(cache, { recursive: true });
  const link = join(cache, "upstream");
  const temporary = link + "." + process.pid;
  symlinkSync(directory, temporary, "dir");
  renameSync(temporary, link);

  if (!consumer) return;
  prepareSpecs(join(cache, "specs"), directory);
  if (generated) prepareGenerated(cache, realpathSync(generated));
  const fromHere = (path: string) => relative(process.cwd(), path) || ".";
  const mounts = {
    rattle_lemmas: installedLibrary() + (generated ? "/.cache/generated" : ""),
    std: fromHere(resolve(path, "antt/lib")), native: fromHere(resolve(path, "antt/lib/native")),
    ...(generated && { "Rattle.core.specs": fromHere(resolve(generated)), RattleGenerated: fromHere(resolve(path, "rattle/logic/generated")) }),
  };
  console.log("Rattle " + upstream + ". Merge into antt-project.json");
  console.log(JSON.stringify({ mounts, "native-extensions": generated ? ["nat", "char", "string"] : ["nat"] }, null, 2));
}

export function setupLibrary() {
  const error = setup(checkout, undefined, false);
  if (error) throw new Error(error);
}

// Generated projects need the very same Ordering type as their core specs.
// Prepare a second project using those mounts without changing tracked files.
function prepareGenerated(cache: string, core: string) {
  const directory = join(cache, "generated");
  const src = join(directory, "src");
  mkdirSync(src, { recursive: true });
  for (const file of readdirSync(join(root, "src")).filter(f => f.endsWith(".antt"))) {
    const text = readFileSync(join(root, "src", file), "utf8");
    writeFileSync(join(src, file), text.replace(/^(?:pub mod Vendor|use rattle_lemmas\.Vendor\.Rattle(?:Generated)?)\n/gm, ""));
  }
  const mounts = { std: "../upstream/antt/lib", native: "../upstream/antt/lib/native",
    "Rattle.core.specs": core, RattleGenerated: "../upstream/rattle/logic/generated" };
  writeFileSync(join(directory, "antt-project.json"), JSON.stringify({
    name: "rattle_lemmas", mounts, "native-extensions": ["nat", "char", "string"],
  }));
}
