import type { Answer, Lemma, Registry, Source } from "./card.ts";
import { normalizeQuery } from "./spelling.mts";
import type { Hit, Query } from "./rank.mts";

export interface Release { version: string; rattle: string }

export function example({ name, statement, parameters, imports, unfold, proof }: Answer) {
  const type = statement.replace(/^(\{[^ :{}]+\}) \u2192 /, "$1 : ");
  return [...imports, "", name + (type === statement ? " : " : " ") + type,
    ...(unfold ? ["unfolding " + unfold] : []), [name, ...parameters, "=", proof].join(" ")].join("\n");
}

function sources(card: Lemma) {
  const list: Source[] = card.sources.map(({ repo, commit, path, line, licence }) => ({ repo, commit, path, line, licence }));
  if ("path" in card) list.unshift({
    repo: "anthropics/rattle", commit: card.upstream, path: card.path, line: card.line, licence: "Apache-2.0",
  });
  return list;
}

export function fields(card: Lemma, copy?: Registry) {
  const { id, name, home, statement } = card;
  const imports = card.home === "tactic" ? card.imports : card.import ? [card.import] : [];
  return {
    id, kind: home, name, checked: card.checked[card.upstream.slice(0, 7)] === "accepted",
    statement, imports, ...(copy && { instead: { id: copy.id, imports: [copy.import] } }),
  };
}

export function result(hit: Hit, input: Query, copy?: Registry) {
  const goal = hit.application ?? hit;
  const same = input.statement && goal.statement && normalizeQuery(input.statement) === normalizeQuery(goal.statement);
  const match = input.name ? "name" : same ? "same" : hit.kind === "names" ? "uses" : "similar";
  return {
    ...fields(hit, copy), match, examples: "proof" in goal ? [example(goal)] : [],
    ...(hit.statement === null && { sources: sources(hit) }),
  };
}

export function envelope({ version, rattle }: Release, results: ReturnType<typeof fields>[]) {
  return { version, rattle, results };
}

export function detail({ version, rattle }: Release, card: Lemma, copy?: Registry) {
  const examples = card.home === "tactic" ? [example(card)] :
    "applications" in card ? (card.applications ?? []).map(example) : [];
  return { version, rattle, ...fields(card, copy), examples, uses: card.names, sources: sources(card) };
}
