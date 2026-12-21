// Check aliases outside anonymous sections, in a disposable copy of the
// defining module. Named module parameters remain in scope at import time.
// This tests the type, independently of public visibility and import spelling.
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { mountSpecs } from "./answer-project.mts";
import type { Upstream } from "./card.ts";
import { indexUpstream } from "./index-upstream.mts";
import { checkout, root, upstream } from "./paths.mts";

const audit = new Set<Upstream>();
const { cards, projects } = indexUpstream(audit);
const dir = mkdtempSync(join(tmpdir(), "lemma-sections-"));

function copyTree(from: string, to: string) {
  mkdirSync(to, { recursive: true });
  for (const file of readdirSync(from, { withFileTypes: true })) {
    const target = join(to, file.name);
    const source = join(from, file.name);
    if (file.isDirectory()) copyTree(source, target);
    else copyFileSync(source, target);
  }
}

interface Report {
  declared: Record<string, string[]>;
  modules: { name: string; declaration_reports: { name: string; status: string }[] }[];
}

try {
  const specs = join(dir, "Rattle");
  mountSpecs(specs, readdirSync(join(checkout, "rattle/library")).filter(c => c !== "third_party"));
  const directories = projects.map(p => p.mounts![p.name]);
  for (const path of directories) {
    copyTree(join(checkout, path, "src"), join(dir, path, "src"));
    copyFileSync(join(checkout, path, "antt-project.json"), join(dir, path, "antt-project.json"));
  }
  const probes = cards.filter(c => audit.has(c));
  for (const card of probes) {
    const target = join(dir, card.path.replace(/^rattle\/library\//, "Rattle/src/"));
    const levels: string[] = [];
    const type = card.statement.replace(/(^|→ )\{([^{}:=]+)\} (?:→ )?/gu, (_, prefix, level) => {
      levels.push(level);
      return prefix;
    });
    const alias = "signatureProbe" + card.line;
    const params = levels.length ? " {" + levels.join(" ") + "}" : "";
    const text = "\n" + alias + params + " : " + type + "\n" + alias + " = " + card.name + "\n";
    // Some pinned sources are symlinks. Replace the scratch entry itself.
    writeFileSync(target + ".probe", readFileSync(target, "utf8") + text);
    renameSync(target + ".probe", target);
  }
  const passed = new Set<string>();
  for (const path of [...directories, "Rattle"]) {
    const result = spawnSync(join(checkout, "antt/target/release/antt"), ["report", "--declared", "src"], {
      cwd: join(dir, path), encoding: "utf8", maxBuffer: 128 << 20,
    });
    if (result.error || !result.stdout) throw result.error ?? new Error(result.stderr);
    if (result.status !== 0 && result.status !== 1 && result.status !== 2) throw new Error("Audit failed for " + path);
    const report: Report = JSON.parse(result.stdout);
    for (const mod of report.modules) {
      const rejected = new Set(mod.declaration_reports.filter(d => d.status !== "admitted").map(d => d.name));
      for (const name of report.declared[mod.name] ?? []) {
        if (name.startsWith("signatureProbe") && !rejected.has(name)) passed.add(mod.name + "." + name);
      }
    }
  }
  const hidden = probes.filter(c => !passed.has(c.module + ".signatureProbe" + c.line))
    .map(c => c.module + "." + c.name).sort();
  console.log(probes.length, "parameterized signatures,", hidden.length, "unavailable");
  writeFileSync(join(root, "data/unprintable.json"), JSON.stringify({ upstream, hidden }, null, 2) + "\n");
} finally {
  rmSync(dir, { recursive: true, force: true });
}
