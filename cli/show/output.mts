/**
 * The public JSON of `find`, `show` and the site. Every field is listed here by name, so a
 * new field of a stored card cannot reach users by accident.
 * @module
 */

import {
  type Answer,
  type Application,
  applicationsOf,
  type Family,
  isAnswer,
  isFamily,
  isUpstream,
  Kind,
  type Lemma,
  RATTLE_REPOSITORY,
  type Recipe,
  type Source,
  type Upstream,
  usesOf,
} from '../catalog/card.mts';
import { renamed, renameNotice } from '../catalog/renames.mts';
import type { Release } from '../paths.mts';
import { normalizeQuery } from '../query/spelling.mts';
import { Match } from '../search/match.mts';
import type { Hit, Query } from '../search/rank.mts';
import type { Resolution } from '../search/resolve.mts';

/** A lemma as both commands describe it. */
export interface LemmaSummary {
  readonly id: string;
  readonly kind: Kind;
  readonly name: string;

  /** Our own run of AnTT accepted this proof or an example that uses it. */
  readonly checked: boolean;

  /** `null` when the licence of the source does not permit a copy. */
  readonly statement: string | null;

  readonly imports: string[];

  /** Binders of the module, which an importing module has to repeat. */
  readonly moduleParameters?: string;

  /** What to know about the statement or the import before using them. */
  readonly notice?: string;

  /** A proof to use in place of a declaration that cannot be imported. */
  readonly instead?: Replacement;

  /** The id of a proof with other premises or types. */
  readonly related?: string;

  /** The reviewed proof that led to this declaration. */
  readonly evidence?: Evidence;
}

export interface Replacement {
  readonly id: string;
  readonly imports: string[];

  /** Only when it is written differently from the original. */
  readonly statement?: string | null;
}

export interface Evidence {
  readonly id: string;
  readonly statement: string | null;
  readonly sources: Source[];

  /** A complete file that applies the declaration to this very statement. */
  readonly application?: string;

  readonly warning?: string;
}

/** A lemma in a list, with at most one example. */
export interface Listing extends LemmaSummary {
  readonly examples: string[];

  /** Only for a lemma without a statement, which users have to look up. */
  readonly sources?: Source[];
}

export interface SearchResult extends Listing {
  readonly match: MatchLabel;

  /** The old name in the query, for a lemma that has a new one. */
  readonly renamedFrom?: string;
}

/** Everything about one lemma, except the project that it needs. */
export interface LemmaDetail extends LemmaSummary, Release {
  /** A file header for modules with parameters. */
  readonly importFile?: string;

  readonly examples: string[];

  /** Where the examples come from, in the same order. */
  readonly exampleSources: ExampleCredit[];

  /** Qualified names of the definitions in the statement. */
  readonly uses: string[];

  readonly sources: Source[];
}

export interface ExampleCredit {
  /** The id of the declaration whose statement the example repeats. */
  readonly copiedFrom?: string;

  readonly sources: Source[];
}

/** What a result has in common with the query. */
export const MatchLabel = { NAME: 'name', SAME: 'same', SIMILAR: 'similar', USES: 'uses' } as const;
export type MatchLabel = (typeof MatchLabel)[keyof typeof MatchLabel];

export function toSearchResult(hit: Hit, query: Query, resolution: Resolution): SearchResult {
  return {
    ...toListing(resolution, hit.application),
    match: matchLabel(hit, query),
    ...renameNotice(renamed(query.name ?? '')),
  };
}

function matchLabel(hit: Hit, query: Query): MatchLabel {
  if (query.name) return MatchLabel.NAME;

  const { statement } = hit.application ?? hit;
  if (isSameText(query.statement, statement)) return MatchLabel.SAME;
  return hit.match === Match.NAMES ? MatchLabel.USES : MatchLabel.SIMILAR;
}

function isSameText(goal: string | undefined, statement: string | null): boolean {
  if (!goal || !statement) return false;
  return normalizeQuery(goal) === normalizeQuery(statement);
}

export function toListing(resolution: Resolution, application?: Application): Listing {
  const { card } = resolution;
  const proof = application ?? card;
  return {
    ...toSummary(resolution),
    examples: isAnswer(proof) ? [exampleFile(proof)] : [],
    ...(card.statement === null && { sources: sourcesOf(card) }),
  };
}

export function toLemmaDetail({ version, rattle }: Release, resolution: Resolution): LemmaDetail {
  const { card, evidence } = resolution;
  const ownExamples = card.kind === Kind.TACTIC ? [card] : applicationsOf(card);
  const examples = evidence ? [] : ownExamples;

  return {
    version,
    rattle,
    ...toSummary(resolution),
    ...(card.importFile && { importFile: card.importFile }),
    examples: examples.map(exampleFile),
    exampleSources: examples.map(toExampleCredit),
    uses: usesOf(card),
    sources: sourcesOf(card),
  };
}

function toSummary({ card, evidence, copy, related }: Resolution): LemmaSummary {
  const { id, kind, name, checked, statement, moduleParameters, notice } = card;
  return {
    id,
    kind,
    name,
    checked,
    statement,
    imports: card.imports ?? [],
    ...(moduleParameters && { moduleParameters }),
    ...(notice && { notice }),
    ...(copy && { instead: toReplacement(card, copy) }),
    ...(related && { related }),
    ...(evidence && { evidence: toEvidence(card, evidence) }),
  };
}

function toReplacement({ statement }: Lemma, copy: Lemma): Replacement {
  return {
    id: copy.id,
    imports: copy.imports ?? [],
    ...(copy.statement !== statement && { statement: copy.statement }),
  };
}

function toEvidence(card: Lemma, family: Family): Evidence {
  const { id, statement, fingerprint, demonstration } = family;
  const example = statement
    ? applicationsOf(card).find((application) => application.statement === statement)
    : undefined;
  const application = demonstration ?? (example && exampleFile(example));
  const isSameFact = fingerprint === card.fingerprint || statement === card.statement;
  const mayDiffer = statement && !application && !isSameFact;

  return {
    id,
    statement,
    sources: sourcesOf(family),
    ...(application && { application }),
    ...(mayDiffer && { warning: 'Premises or types differ.' }),
  };
}

function toExampleCredit(proof: Answer): ExampleCredit {
  return {
    ...(proof.copiedFrom && { copiedFrom: proof.copiedFrom }),
    sources: sourcesOf(proof),
  };
}

/** A complete AnTT file, ready to save and check. */
export function exampleFile(proof: Recipe & { statement: string }): string {
  const { statement, parameters, imports, unfold } = proof;
  const name = freeName(proof.name, imports);
  // Universe parameters of a declaration go before its colon.
  const type = statement.replace(/^(\{[^:{}]+\}) \u2192 /, '$1 : ');
  const signature = type === statement ? `${name} : ${type}` : `${name} ${type}`;

  return [
    ...imports,
    '',
    signature,
    ...(unfold ? [`unfolding ${unfold}`] : []),
    [name, ...parameters, '=', proof.proof].join(' '),
  ].join('\n');
}

/** An example is often named after the lemma that it imports. */
function freeName(preferred: string, imports: readonly string[]): string {
  const imported = new Set(imports.flatMap((line) => line.split(/[, ]+/)));
  let name = preferred;
  while (imported.has(name)) {
    name += '-example';
  }
  return name;
}

/** The witness that reviewers selected comes first, and the Rattle source before all others. */
function sourcesOf(card: Lemma | Answer): Source[] {
  const sources = card.sources.map(toPublicSource);
  if (isUpstream(card)) return [upstreamSource(card), ...sources];
  if (!isFamily(card) || !card.witness) return sources;

  const [witness] = sources.splice(card.witness, 1);
  return [witness, ...sources];
}

function toPublicSource({ repo, commit, path, line, licence }: Source): Source {
  return { repo, commit, path, line, licence };
}

export function upstreamSource(card: Upstream): Source {
  return {
    repo: RATTLE_REPOSITORY,
    commit: card.rattle,
    path: card.sourcePath ?? card.path,
    line: card.line,
    licence: card.licence ?? null,
  };
}
