import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tools } from "../mcp/server.mts";
import { checkImports } from "./check.mts";
import { stripComments } from "./harvest.mts";
import type { Lemma } from "./card.ts";
import { createShow } from "./guide.mts";
import { envelope, listing, result } from "./output.mts";
import { readJson, root } from "./paths.mts";
import { readIndex, release } from "./query.mts";
import { createResolver, searchOutput } from "./rank.mts";
import { notice, renames } from "./renames.mts";
import { commands, exits, flags } from "./search-cli.mts";

type Fields = Record<string, string>;
type Surface = Record<"lemmas" | "aliases" | "modules" | "commands" | "flags" | "exits" | "mcp" | "json", Fields>;

export function aliases(directory: string, write = false) {
  for (const r of renames) {
    const [, area, old] = r.old.split(".");
    const [, target, name] = r.new.split(".");
    assert.match(r.old, /^rattle_lemmas\.\w+\.[^.\s]+$/);
    assert.match(r.new, /^rattle_lemmas\.\w+\.[^.\s]+$/);
    assert.match(r.version, /^0\.\d+\.\d+$/);
    assert.notEqual(area, target, "AnTT cannot re-export from the same module");
    const path = join(directory, "src", area + ".antt");
    const text = readFileSync(path, "utf8");
    const line = "pub from rattle_lemmas." + target + " use " + name + " as " + old;
    const active = stripComments(text).split("\n").some(row => row.trim().replace(/\s+/g, " ") === line);
    if (write && !active) {
      writeFileSync(path, text.replace(/^(?:--[^\n]*\n|\n)*/, header => header + line + "\n"));
    }
    checkImports(["from rattle_lemmas." + area + " use " + old], directory);
    assert.ok(write || active, "Wrong alias target, expected " + line);
  }
}

// Walk actual serialized values, including optional fields and array items.
function observe(fields: Fields, key: string, value: unknown) {
  const type = value === null ? "null" : Array.isArray(value) ? "array" : typeof value;
  const types = new Set(fields[key]?.split("|"));
  types.add(type);
  fields[key] = [...types].sort().join("|");
  if (Array.isArray(value)) for (const item of value) observe(fields, key + "[]", item);
  else if (value && typeof value === "object") {
    for (const [name, item] of Object.entries(value)) {
      observe(fields, key + "." + (key.endsWith(".mounts") ? "*" : name), item);
    }
  }
}

function exportedModules(path: string, prefix = "rattle_lemmas"): string[] {
  const file = existsSync(path + ".antt") ? path + ".antt" : join(path, "Lib.antt");
  const text = readFileSync(file, "utf8");
  return [...text.matchAll(/^pub mod (\w+)/gm)].flatMap(([, name]) => {
    const id = prefix + "." + name;
    return [id, ...exportedModules(join(path, name), id)];
  });
}

export function surface(cards: Lemma[], directory = root): Surface {
  aliases(directory);
  const names = (keys: string[]): Fields => Object.fromEntries(keys.map(k => [k, "present"]));
  const modules = names(exportedModules(join(directory, "src")));
  const api: Surface = { modules, lemmas: {}, aliases: {}, commands: names(Object.keys(commands)),
    flags: names(Object.keys(flags)), exits: Object.fromEntries(exits.entries()), mcp: {}, json: {} };
  for (const { name, inputSchema } of tools) {
    api.mcp[name] = inputSchema.type;
    for (const [field, schema] of Object.entries(inputSchema.properties!)) {
      const { type, enum: values } = schema as { type: string; enum?: string[] };
      api.mcp[name + "." + field] = type + (inputSchema.required?.includes(field) ? "" : "?");
      for (const value of values ?? []) api.mcp[name + "." + field + "=" + value] = type;
    }
  }
  const show = createShow(cards);
  const resolve = createResolver(cards);
  observe(api.json, "find", searchOutput(release, {}, [], "No results"));
  for (const card of cards) {
    if (card.kind === "rattle-lemmas") api.lemmas[card.id] = card.statement;
    const copy = resolve(card);
    const row = result({ ...card, match: "exact" }, {}, copy);
    observe(api.json, "find.results[]", row);
    observe(api.json, "kind", envelope(release, [listing(copy)]));
    observe(api.json, "show", show(card.id));
  }
  for (const key of ["find.results[]", "show"]) observe(api.json, key, notice({ old: "", new: "", version: "" }));
  for (const r of renames) {
    assert.ok(api.modules[r.old.slice(0, r.old.lastIndexOf("."))], "Unexported alias " + r.old);
    assert.ok(api.lemmas[r.new] && !api.lemmas[r.old], "Invalid rename " + r.old);
    api.lemmas[r.old] = api.lemmas[r.new];
    api.aliases[r.old] = r.version;
  }
  return api;
}

export function compare(before: Surface, after: Surface, version: string) {
  const minor = (v: string) => Number(v.split(".")[1]);
  for (const [id, since] of Object.entries(after.aliases)) {
    if (!before.aliases[id]) assert.equal(since, version, id + " must be introduced in " + version);
  }
  for (const section of Object.keys(before) as (keyof Surface)[]) {
    for (const [key, value] of Object.entries(before[section])) {
      const since = before.aliases[key];
      if ((section === "lemmas" || section === "aliases") && since && !after.lemmas[key] &&
          version.endsWith(".0") && minor(version) > minor(since) + Number(!since.endsWith(".0"))) continue;
      assert.equal(after[section][key], value, "Removed or changed " + section + " " + key);
    }
  }
}

export function checkPublic() {
  const api = surface(readIndex());
  assert.deepEqual(api, readJson(join(root, "public.json")), "Regenerate public.json with npx tsx tools/public.mts");
  const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8" });
  const last = git("tag", "--merged", "HEAD", "--sort=-version:refname").split("\n")
    .find(tag => /^v\d+\.\d+\.\d+$/.test(tag) && tag !== "v0.1.0" && "refs/tags/" + tag !== process.env.GITHUB_REF);
  if (!last) return console.log("No published baseline yet. Compatibility checks start with 0.1.1.");
  compare(JSON.parse(git("show", last + ":public.json")), api, release.version);
  console.log("Compatible with", last);
}

if (import.meta.main) writeFileSync(join(root, "public.json"), JSON.stringify(surface(readIndex()), null, 2) + "\n");
