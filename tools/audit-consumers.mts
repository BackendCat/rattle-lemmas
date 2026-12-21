// One file per card, in a different project. The only proof term is the
// public name in the card's import. Never copy a definition or proof body.
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mountSpecs } from "./answer-project.mts";
import type { indexUpstream } from "./index-upstream.mts";
import { tokens, type Family, type Upstream } from "./card.ts";
import { levelBinder, stripComments } from "./harvest.mts";
import { checkout, readJson } from "./paths.mts";

// Universe parameters on declarations go before the colon in AnTT.
export function alias(statement: string, name: string, rhs: string) {
  const levels: string[] = [];
  const type = statement.replace(levelBinder, (_, prefix, level) => {
    levels.push(level);
    return prefix;
  });
  const params = levels.length ? " {" + levels.join(" ") + "}" : "";
  return name + params + " : " + type + "\n" + name + " = " + rhs + "\n";
}

function consumer(card: Upstream, parameters: string, name: string) {
  if (!card.import) throw new Error("Missing import for " + card.id);
  const source = stripComments(readFileSync(join(checkout, card.path), "utf8"));
  const before: string[] = [];
  const after = [card.import];
  // Restore public notation (including projections opened on a module
  // argument such as F.field) and only the support names we need.
  const opened = source.match(/^open .*(?:\n[ \t]+.+)*/gm) ?? [];
  const words = new Set(tokens([parameters, card.statement, ...opened].join(" ")).flatMap(w => [w, w.split(".")[0]]));
  // Include notation and instances that are used without their own name.
  const needed = (name: string) => words.has(name) || words.has(name.replaceAll("◌", "")) ||
    (["[]", "◌∷◌"].includes(name) && words.has("[")) || name === "ℝ_field" || name.startsWith("the_");
  const local = card.import.split(" use ")[0];
  // Use the public re-exports of private List, Quot and Indexed helpers.
  for (const [, from, list] of source.matchAll(/^(?:(?:unfoldable|abbrev|pub) )*from (.+?) use[ \t]*(.*(?:\n[ \t]+.+)*)/gm)) {
    const items = list.split(",").map(s => s.trim()).filter(item => needed(item.split(/\s+as\s+/).at(-1)!));
    if (!items.length) continue;
    let target = from;
    if (from.startsWith("std.List.")) target = "std.List";
    if (from.startsWith("std.Quot.Defs")) target = from.replace("std.Quot.Defs", "std.Quot");
    if (from.startsWith("std.M.Indexed.")) target = local.slice(5);
    (target.includes(" ") ? after : before).push("from " + target + " use " + items.join(", "));
  }
  for (const [, from, args, as] of source.matchAll(/^(?:pub )?use (\S+)( (?!as ).*?)?(?: as (\S+))?$/gm)) {
    const prefix = (as ?? from.split(".").at(-1)) + ".";
    if (![...words].some(w => w.startsWith(prefix))) continue;
    (args ? after : before).push("use " + from.replace(/^std\.List\.Defs\b/, "std.List") + (args ?? "") + (as ? " as " + as : ""));
  }
  const locals = new Set<string>();
  if (card.module === "std.Quot.Defs" && needed("mk")) locals.add("mk");
  // Fields belong to their record and are not standalone imports.
  const topLevel = source.replace(/^([ \t]*)pub record .*(?:\n\1[ \t]+.*)*/gm, line => line.split("\n")[0]);
  for (const [, id] of topLevel.matchAll(/^[ \t]*(?:(?:abbrev|unfoldable|opaque) )*pub (?:data |record )?(\S+)\s*[:{(]/gm)) {
    if (needed(id) && id !== card.name) locals.add(id);
  }
  if (locals.size) after.push(local + " use " + [...locals].join(", "));
  const fixity = (source.match(/^infix[lr]? .+/gm) ?? []).map(line => line.split(" "))
    .map(([kind, n, ...ops]) => [kind, n, ...ops.filter(op => opened.some(o => o.includes(op)))])
    .filter(f => f.length > 2).map(f => f.join(" "));
  return [
    ...before, "mod " + name + " " + parameters + " where", ...after, ...fixity, ...opened,
    alias(card.statement, "probe", card.publicRoute.name),
  ].join("\n");
}

type Inventory = ReturnType<typeof indexUpstream>;

function mountConsumers(dir: string, projects: Inventory["projects"]) {
  const specs = join(dir, "Rattle");
  const crates = readdirSync(join(checkout, "rattle/library")).filter(c => c !== "third_party");
  const project = mountSpecs(specs, crates);
  // The spec tree has dependencies beyond those of the answer projects.
  const logic = join(checkout, "rattle/logic");
  for (const path of ["checker", "floats", "linux/descriptors", "reordering"]) {
    const directory = join(logic, path);
    const config = readJson<{ name: string; mounts: Record<string, string> }>(join(directory, "antt-project.json"));
    project.mounts[config.name] = directory;
    for (const [name, relative] of Object.entries(config.mounts)) project.mounts[name] = join(directory, relative);
  }
  writeFileSync(join(specs, "antt-project.json"), JSON.stringify(project));
  const mounts: Record<string, string> = { ...project.mounts, Rattle: specs };
  for (const p of projects) mounts[p.name] = join(checkout, p.mounts![p.name]);
  // reals_classical.Unique uses excluded middle. This allowance is confined
  // to the import audit and never applies to registry proofs or answers.
  const config = { ...project, name: "Audit", mounts, axioms: ["Prim.Axiom.lem"] };
  writeFileSync(join(dir, "antt-project.json"), JSON.stringify(config));
}

interface Report {
  verdict: string;
  trust: { assumed: string[]; on_trust_by_module: unknown[] };
  declared: Record<string, string[]>;
  modules: {
    name: string;
    verdict: string;
    kernel_checked: boolean;
    counts: { with_holes: number; admitted_by_signature: number };
    leads_to: string[];
  }[];
}

function accepted(verdict: string) {
  return verdict === "accepted" || verdict === "accepted:with-axioms";
}

export function auditConsumers({ named, projects }: Inventory, families: Family[] = []) {
  const probes = new Map(named);
  const targets = new Map([...named].map(([card, params]) => [card.id, { card, params }]));
  for (const family of families) {
    if (family.home !== "upstream") continue;
    const target = targets.get(family.match);
    if (!target) continue;
    const { id, statement, publicRoute, import: line, mount } = family;
    if (!statement) throw new Error("Missing family signature for " + id);
    probes.set({ ...target.card, home: "upstream", id, statement, publicRoute, import: line, mount }, target.params);
  }
  if (!probes.size) throw new Error("No parameterized imports found");
  const dir = mkdtempSync(join(tmpdir(), "lemma-consumers-"));
  try {
    mountConsumers(dir, projects);
    mkdirSync(join(dir, "src"));
    const files = new Map<string, Upstream>();
    for (const [card, parameters] of probes) {
      const name = "C" + files.size;
      files.set(name, card);
      writeFileSync(join(dir, "src", name + ".antt"), consumer(card, parameters, name));
    }
    const root = [...files.keys()].map(name => "pub mod " + name + "\n").join("");
    writeFileSync(join(dir, "src/Lib.antt"), root);
    const result = spawnSync(join(checkout, "antt/target/release/antt"), ["report", "--declared", "--no-cache", "src"], {
      cwd: dir, encoding: "utf8", maxBuffer: 128 << 20,
    });
    if (result.error || !result.stdout || ![0, 1, 2].includes(result.status ?? -1)) {
      throw result.error ?? new Error("Consumer audit failed: " + result.stderr);
    }
    const report: Report = JSON.parse(result.stdout);
    if (report.trust.assumed.some(a => a !== "Prim.Axiom.lem") || report.trust.on_trust_by_module.length) {
      throw new Error("Unexpected trust in consumer audit");
    }
    // AnTT can admit a probe while a transitive dependency has errors.
    // Exclude the entire affected set, then CI rechecks the filtered project.
    const bad = new Set(report.modules.filter(m => !accepted(m.verdict) || !m.kernel_checked ||
      m.counts.with_holes || m.counts.admitted_by_signature).map(m => m.name));
    const modules = new Set(report.modules.map(m => m.name));
    let previous;
    do {
      previous = bad.size;
      for (const m of report.modules) {
        if (m.leads_to.some(d => bad.has(d) || !modules.has(d))) bad.add(m.name);
      }
    } while (bad.size !== previous);
    const failed: Upstream[] = [];
    for (const [name, card] of files) {
      const key = "Audit." + name;
      if (!modules.has(key)) throw new Error("Missing consumer module for " + card.id);
      if (bad.has(key) || !report.declared[key]?.includes("probe")) failed.push(card);
    }
    if (!failed.length && (result.status !== 0 || !accepted(report.verdict) || bad.size)) {
      throw new Error("Consumer project failed: " + report.verdict + " " + result.stderr);
    }
    console.log(files.size, "consumer aliases,", failed.length, "unavailable, assumptions:", report.trust.assumed);
    return failed;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
