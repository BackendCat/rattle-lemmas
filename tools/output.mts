import { notice, renamed } from "./renames.mts";
import type { Answer, Lemma, Source, Upstream } from "./card.ts";
import { normalizeQuery } from "./spelling.mts";
import type { Hit, Query } from "./rank.mts";

export interface Release { version: string; rattle: string }

export function example(card: Answer) {
  const { statement, parameters, imports, unfold, proof } = card;
  const imported = new Set(imports.flatMap(line => line.split(/[, ]+/)));
  let name = card.name;
  while (imported.has(name)) name += "-example";
  const type = statement.replace(/^(\{[^ :{}]+\}) \u2192 /, "$1 : ");
  return [...imports, "", name + (type === statement ? " : " : " ") + type,
    ...(unfold ? ["unfolding " + unfold] : []), [name, ...parameters, "=", proof].join(" ")].join("\n");
}

export function upstreamSource(card: Upstream): Source {
  return { repo: "anthropics/rattle", commit: card.rattle, path: card.sourcePath ?? card.path,
    line: card.line, licence: card.licence ?? null };
}

function sources(card: Lemma | Answer) {
  const list: Source[] = card.sources.map(({ repo, commit, path, line, licence }) => ({ repo, commit, path, line, licence }));
  if ("path" in card) list.unshift(upstreamSource(card));
  return list;
}

export function fields(card: Lemma, copy?: Lemma) {
  const { id, name, kind, statement } = card;
  const imports = card.imports ?? [];
  return {
    id, kind, name, checked: card.checked,
    statement, imports, ...(copy && { instead: { id: copy.id, imports: copy.imports ?? [] } }),
  };
}

export function result(hit: Hit, input: Query, copy?: Lemma) {
  const rename = input.name ? renamed(input.name) : undefined;
  const goal = hit.application ?? hit;
  const same = input.statement && goal.statement && normalizeQuery(input.statement) === normalizeQuery(goal.statement);
  const match = input.name ? "name" : same ? "same" : hit.match === "names" ? "uses" : "similar";
  return { ...listing(hit, copy, hit.application), match, ...notice(rename) };
}

export function listing(card: Lemma, copy?: Lemma, use?: Answer) {
  const goal = use ?? card;
  return { ...fields(card, copy), examples: "proof" in goal ? [example(goal)] : [],
    ...(card.statement === null && { sources: sources(card) }) };
}

export function envelope({ version, rattle }: Release, results: ReturnType<typeof fields>[]) {
  return { version, rattle, results };
}

export function detail({ version, rattle }: Release, card: Lemma, copy?: Lemma) {
  const proofs = card.kind === "tactic" ? [card] : "applications" in card ? card.applications ?? [] : [];
  const exampleSources = proofs.map(proof => ({
    ...(proof.copiedFrom && { copiedFrom: proof.copiedFrom }), sources: sources(proof),
  }));
  return { version, rattle, ...fields(card, copy), examples: proofs.map(example), exampleSources,
    uses: card.names, sources: sources(card) };
}
