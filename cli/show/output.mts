import {
  type Answer,
  Kind,
  type Lemma,
  type Recipe,
  type Signature,
  type Source,
  type Upstream,
} from '../catalog/card.mts';
import { notice, renamed } from '../catalog/renames.mts';
import { normalizeQuery } from '../query/spelling.mts';
import { Match } from '../search/match.mts';
import type { Hit, Query, Resolution } from '../search/rank.mts';

export interface Release {
  version: string;
  rattle: string;
}

export function example(card: Recipe & { statement: string }) {
  const { statement, parameters, imports, unfold, proof } = card;
  const imported = new Set(imports.flatMap((line) => line.split(/[, ]+/)));
  let name = card.name;
  while (imported.has(name)) name += '-example';
  const type = statement.replace(/^(\{[^:{}]+\}) \u2192 /, '$1 : ');
  return [
    ...imports,
    '',
    name + (type === statement ? ' : ' : ' ') + type,
    ...(unfold ? [`unfolding ${unfold}`] : []),
    [name, ...parameters, '=', proof].join(' '),
  ].join('\n');
}

export function upstreamSource(card: Upstream): Source {
  return {
    repo: 'anthropics/rattle',
    commit: card.rattle,
    path: card.sourcePath ?? card.path,
    line: card.line,
    licence: card.licence ?? null,
  };
}

function sources(card: Lemma | Answer) {
  const list: Source[] = card.sources.map(({ repo, commit, path, line, licence }) => ({
    repo,
    commit,
    path,
    line,
    licence,
  }));
  if ('witness' in card && card.witness) list.unshift(...list.splice(card.witness, 1));
  if ('path' in card) list.unshift(upstreamSource(card));
  return list;
}

type WithContext = Lemma & { moduleParameters?: string; importFile?: string };

export function fields({ card, evidence, copy, related }: Resolution) {
  const { id, name, kind, statement, moduleParameters }: WithContext = card;
  const imports = card.imports ?? [];
  const uses = 'applications' in card ? card.applications : undefined;
  const checked = evidence?.statement && uses?.find((a) => a.statement === evidence.statement);
  const application = evidence?.demonstration ?? (checked ? example(checked) : undefined);
  const differs =
    evidence?.statement &&
    !application &&
    evidence.fingerprint !== card.fingerprint &&
    evidence.statement !== statement;
  return {
    id,
    kind,
    name,
    checked: card.checked,
    statement,
    imports,
    ...(moduleParameters && { moduleParameters }),
    ...(copy && {
      instead: {
        id: copy.id,
        imports: copy.imports ?? [],
        ...(statement !== copy.statement && { statement: copy.statement }),
      },
    }),
    ...(related && { related }),
    ...(evidence && {
      evidence: {
        id: evidence.id,
        statement: evidence.statement,
        sources: sources(evidence),
        ...(application && { application }),
        ...(differs && { warning: 'Premises or types differ.' }),
      },
    }),
  };
}

export function result(hit: Hit, input: Query, resolved: Resolution) {
  const rename = input.name ? renamed(input.name) : undefined;
  const goal = hit.application ?? hit;
  const same =
    input.statement &&
    goal.statement &&
    normalizeQuery(input.statement) === normalizeQuery(goal.statement);
  const match = matchLabel(input, hit, Boolean(same));
  return { ...listing(resolved, hit.application), match, ...notice(rename) };
}

// What a result has in common with the query, as the answer reports it.
export const MatchLabel = { NAME: 'name', SAME: 'same', SIMILAR: 'similar', USES: 'uses' } as const;
export type MatchLabel = (typeof MatchLabel)[keyof typeof MatchLabel];

function matchLabel(input: Query, hit: Hit, same: boolean): MatchLabel {
  if (input.name) return MatchLabel.NAME;
  if (same) return MatchLabel.SAME;
  return hit.match === Match.NAMES ? MatchLabel.USES : MatchLabel.SIMILAR;
}

export function listing(resolved: Resolution, use?: Answer) {
  const { card } = resolved;
  const goal = use ?? card;
  return {
    ...fields(resolved),
    examples: 'proof' in goal ? [example(goal)] : [],
    ...(card.statement === null && { sources: sources(card) }),
  };
}

export function usesOf(card: Signature) {
  return card.uses ?? card.names;
}

export function detail({ version, rattle }: Release, resolved: Resolution) {
  const { card } = resolved;
  const { importFile }: WithContext = card;
  const proofs = resolved.evidence
    ? []
    : card.kind === Kind.TACTIC
      ? [card]
      : 'applications' in card
        ? (card.applications ?? [])
        : [];
  const exampleSources = proofs.map((proof) => ({
    ...(proof.copiedFrom && { copiedFrom: proof.copiedFrom }),
    sources: sources(proof),
  }));
  return {
    version,
    rattle,
    ...fields(resolved),
    ...(importFile && { importFile }),
    examples: proofs.map(example),
    exampleSources,
    uses: usesOf(card),
    sources: sources(card),
  };
}
