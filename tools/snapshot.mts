// One-time reduction of the demand scan. Normal builds only read the snapshot.
import type { Snapshot } from "./index-ecosystem.mts";
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { ownerCount, signature, type Source } from "./card.ts";
import { definitions, statementOf, stripComments } from "./harvest.mts";
import { readJson, root, upstream } from "./paths.mts";

interface Declaration {
  repo: string;
  path: string;
  line: number;
  name: string;
  context: string[];
  pre: string;
  type: string;
  fi: number;
}

interface Review {
  w: number[];
  ref?: number | null;
}

const scan = process.argv[2];
if (!scan) throw new Error("Usage: npx tsx tools/snapshot.mts <demand scan directory>");
const reviews = readJson<Review[]>(join(scan, "reviewed.json"));
const heads = readJson<Declaration[]>(join(scan, "heads.json"));
const files = readJson<{ body: string }[]>(join(scan, "files.json"));
const sample = readJson<{ repo: string; rev: string }[]>(join(scan, "sample.json"));
const revisions = new Map(sample.map(row => [row.repo, row.rev]));
const licences = new Map<string, string | null>();

function classify(text: string): string | null {
  const body = text.trim().replace(/\s+/g, " ");
  if (/^Apache License Version 2\.0, January 2004/.test(body)) return "Apache-2.0";
  if (/^MIT License Copyright /.test(body) && body.includes("Permission is hereby granted") &&
      body.endsWith("SOFTWARE.")) return "MIT";
  if (body.startsWith("MIT")) return "custom";
  if (body.startsWith("GNU GENERAL PUBLIC LICENSE Version 3")) return "GPL-3.0";
  if (body.startsWith("GNU AFFERO GENERAL PUBLIC LICENSE Version 3")) return "AGPL-3.0";
  if (body.startsWith("GNU LESSER GENERAL PUBLIC LICENSE Version 2.1")) return "LGPL-2.1";
  return null;
}

function licenceOf(repo: string, commit: string, body: string): string | null {
  const spdx = body.match(/SPDX-License-Identifier:\s*([^\n]+)/)?.[1].trim();
  if (spdx) return spdx;
  if (!licences.has(repo)) {
    const git = (...args: string[]) => execFileSync("git", [
      "-C", join(scan, "clones", repo.replace("/", "__")), ...args,
    ], { encoding: "utf8" });
    const file = git("ls-tree", "--name-only", commit).split("\n")
      .find(path => /^(?:licen[cs]e|copying)(?:\..*)?$/i.test(path));
    licences.set(repo, file ? classify(git("show", commit + ":" + file)) : null);
  }
  return licences.get(repo)!;
}

function sourceOf({ repo, path, line, fi }: Declaration): Source {
  const commit = revisions.get(repo);
  if (!commit) throw new Error("Missing revision for " + repo);
  return { repo, path, line, commit, licence: licenceOf(repo, commit, files[fi].body) };
}

const permissive = new Set(["MIT", "Apache-2.0", "ISC", "BSD-2-Clause", "BSD-3-Clause", "Unlicense", "CC0-1.0"]);

function snapshot({ w, ref }: Review, index: number): Snapshot {
  const witnesses = w.map(i => heads[i]);
  const sources = witnesses.map(sourceOf);
  const chosen = sources.findIndex(s => permissive.has(s.licence ?? ""));
  const head = witnesses[Math.max(0, chosen)];
  const body = stripComments(files[head.fi].body);
  const statement = statementOf(head.context, head.pre, head.type);
  const { names, fingerprint } = signature(statement, definitions(body));
  const target = ref == null ? null : heads[ref];
  return {
    id: "family." + (index + 1), upstream,
    statement: chosen < 0 ? null : statement, witness: chosen < 0 ? null : chosen,
    fingerprint, names, sources, also_proved_by: ownerCount(sources),
    expected: target && { path: target.path, line: target.line, name: target.name },
  };
}

const rows = reviews.map(snapshot);
if (rows.length !== 212 || rows.filter(row => row.expected).length !== 123) {
  throw new Error("Expected the 212 reviewed families and 123 covered targets");
}
writeFileSync(join(root, "data/families.json"), JSON.stringify(rows, null, 2) + "\n");

// Select a second independent owner in the original review order, without
// excluding statements that happen to repeat the first witness verbatim.
const holdout = [];
for (const [index, row] of rows.entries()) {
  if (!row.expected || row.witness === null) continue;
  const first = row.sources[row.witness].repo.split("/")[0];
  const witness = row.sources.findIndex(source =>
    source.repo.split("/")[0] !== first && permissive.has(source.licence ?? ""));
  if (witness === -1) continue;
  const head = heads[reviews[index].w[witness]];
  holdout.push({ id: row.id, witness, statement: statementOf(head.context, head.pre, head.type) });
}
writeFileSync(join(root, "data/holdout.json"), JSON.stringify(holdout, null, 2) + "\n");
