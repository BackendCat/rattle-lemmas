/**
 * Finds complete proofs in AnTT source text and groups the proofs of one statement into
 * families.
 * @module
 */

import {
  declarationOf,
  isAnswer,
  isFamily,
  isUpstream,
  Kind,
  type Lemma,
  type Recipe,
  type Source,
} from '../../cli/catalog/card.mts';
import { sha256, signature } from '../../cli/catalog/fingerprint.mts';
import { clean, definitions, type Head, readHeads } from '../shared/declarations.mts';
import { repoKey } from './github.mts';
import { fileLicence, isPermissive } from './licence.mts';
import { checkLocations, sourceLocation, witnessKey } from './review.mts';

/** What became of a family, a statement proved by at least two owners. */
export const FamilyStatus = {
  NEW: 'new',
  KNOWN: 'known',
  UPSTREAM: 'upstream',
  REGISTRY: 'registry',
  TACTIC: 'tactic',
  LINK_ONLY: 'link-only',
} as const;
export type FamilyStatus = (typeof FamilyStatus)[keyof typeof FamilyStatus];

export const SkipReason = {
  INVALID_UTF8: 'invalid-utf8',
  BINARY: 'binary',
  UNBALANCED: 'unbalanced',
  TOO_LARGE: 'too-large',
  SYMLINK: 'symlink',
} as const;
export type SkipReason = (typeof SkipReason)[keyof typeof SkipReason];

export interface Candidate {
  fingerprint: string;
  statement: string | null;
  source: Source;
  length: number;
  proof: string;
}

export interface Queued {
  fingerprint: string;
  statement: string | null;
  owners: number;
  witnesses: Source[];
  proofs?: string[];
  source: Source;
  family?: string;
  target?: string;
  status: FamilyStatus;
  answer?: Recipe;
}

export interface ParsedFile {
  body: string;

  /** The body with every comment blanked out, so that positions stay the same. */
  source: string;
}

const OPENERS = '({[⦃'; // The last one is U+2983
const CLOSERS = ')}]⦄'; // The last one is U+2984

const shared = /^(?:Prim|std|native|RattleGenerated\.Prelude|Rattle\.core)\./;
const builtins = new Set([
  '_',
  '×', // U+00D7
  '⊎', // U+228E
  '⊥', // U+22A5
  '⊤', // U+22A4
  '≡', // U+2261
  'ℕ', // U+2115
  'List',
  'Bool',
  'Option',
]);
const placeholder = /^\$\d+\.\d*$/;
const unfinished = /(?:^|\s)=$|(?:^|[\s({[⦃,])\?|\b(?:sorry|admit|axiom|unproved)\b/u;

export function group(
  candidates: Candidate[],
  cards: Lemma[],
  baseline = new Set<string>(),
): Queued[] {
  checkLocations(candidates);

  const links = new Map(cards.filter(isFamily).map((card) => [card.fingerprint, card]));
  const registry = fingerprintsOf(cards.filter(isRegistryLemma));
  const upstream = fingerprintsOf(cards.filter(isUpstream));

  const queue: Queued[] = [];
  for (const [fingerprint, members] of byFingerprint(candidates)) {
    const owners = new Set(members.map(ownerOf)).size;
    const distinctProofs = new Set(members.map((member) => member.proof)).size;
    if (owners < 2 || distinctProofs < 2) continue;

    const copies = distinctCopies(members);
    const [{ source, statement }, ...others] = copies;
    const link = links.get(fingerprint);
    let status: FamilyStatus = FamilyStatus.LINK_ONLY;
    if (registry.has(fingerprint)) {
      status = FamilyStatus.REGISTRY;
    } else if (upstream.has(fingerprint)) {
      status = FamilyStatus.UPSTREAM;
    } else if (link || baseline.has(fingerprint)) {
      status = FamilyStatus.KNOWN;
    } else if (statement !== null) {
      status = FamilyStatus.NEW;
    }

    const witnesses = others.map((copy) => copy.source);
    const proofs = copies.map((copy) => copy.proof);
    const row: Queued = { fingerprint, statement, owners, source, witnesses, proofs, status };
    if (link && status === FamilyStatus.KNOWN) {
      row.family = link.id;
      const target = declarationOf(link);
      if (target) {
        row.target = target;
      }
    }
    queue.push(row);
  }

  return queue.sort(mostOwnersFirst);
}

function fingerprintsOf(cards: Lemma[]) {
  return new Set(cards.map((card) => card.fingerprint));
}

function isRegistryLemma(card: Lemma) {
  return card.kind === Kind.RATTLE_LEMMAS && !isAnswer(card);
}

function byFingerprint(candidates: Candidate[]) {
  const families = new Map<string, Candidate[]>();
  const locations = new Set<string>();
  for (const candidate of candidates) {
    const location = sourceLocation(candidate.source);
    if (locations.has(location)) throw new Error('Duplicate source location');
    locations.add(location);

    const family = families.get(candidate.fingerprint) ?? [];
    family.push(candidate);
    families.set(candidate.fingerprint, family);
  }

  return families;
}

function ownerOf(candidate: Candidate) {
  return repoKey(candidate.source.repo).split('/')[0];
}

function distinctCopies(members: Candidate[]) {
  const copies = new Map<string, Candidate>();
  for (const member of members.toSorted(bestCopyFirst)) {
    const key = witnessKey(member);
    if (!copies.has(key)) {
      copies.set(key, member);
    }
  }
  return [...copies.values()];
}

/** A copy whose text may be shown comes first, then the shortest. The location settles ties. */
function bestCopyFirst(a: Candidate, b: Candidate) {
  if (a.statement === null && b.statement !== null) return 1;
  if (a.statement !== null && b.statement === null) return -1;
  if (a.length !== b.length) return a.length - b.length;

  const fileA = `${a.source.repo}/${a.source.path}`;
  const fileB = `${b.source.repo}/${b.source.path}`;
  if (fileA !== fileB) return fileA < fileB ? -1 : 1;
  return a.source.line - b.source.line;
}

function mostOwnersFirst(a: Queued, b: Queued) {
  if (a.owners !== b.owners) return b.owners - a.owners;
  return a.fingerprint < b.fingerprint ? -1 : 1;
}

export function extract({ body, source }: ParsedFile, location: Omit<Source, 'line'>): Candidate[] {
  const licence = fileLicence(body, location.licence);
  const names = definitions(source, 'local');
  for (const [, name] of source.matchAll(/^(?:private )?(\S+)\s*:/gm)) {
    names.set(name, `local.${name}`);
  }

  const lines = source.split('\n');
  const candidates: Candidate[] = [];
  for (const head of readHeads(source)) {
    const { fingerprint, statement, names: used } = signature(head.statement, names);
    if (!used.every(isShared)) continue;

    const block = clean(proofBlock(lines, head));
    const code = block.replace(/b?'(?:[^'\\]|\\.)'|"(?:[^"\\]|\\.)*"/gu, '_');
    if (unfinished.test(code)) continue;

    candidates.push({
      fingerprint,
      statement: isPermissive(licence) ? statement : null,
      source: { ...location, line: head.line, licence },
      length: block.length,
      proof: sha256(block.slice(block.indexOf(' =') + 1)),
    });
  }

  return candidates;
}

/** A statement compares across repositories only when every name in it means the same there. */
function isShared(name: string) {
  return shared.test(name) || builtins.has(name) || placeholder.test(name);
}

export function proofBlock(lines: string[], head: Head): string {
  const start = head.line - 1;
  const indent = lines[start].search(/\S/);
  let end = start + 1;
  for (; end < lines.length; end++) {
    const line = lines[end];
    const lineIndent = line.search(/\S/);
    if (lineIndent < 0 || lineIndent > indent) continue;

    // At the indent of the head only another part of the same proof continues it.
    const firstWord = line.trim().split(/\s/, 1)[0];
    if (lineIndent < indent || ![head.name, '=', 'unfolding', ']'].includes(firstWord)) {
      break;
    }
  }

  return lines
    .slice(start, end)
    .map((line) => line.slice(indent).trimEnd())
    .join('\n')
    .trimEnd();
}

export function parseFile(input: Buffer): ParsedFile | SkipReason {
  let body: string;
  try {
    body = new TextDecoder('utf-8', { fatal: true }).decode(input);
  } catch {
    return SkipReason.INVALID_UTF8;
  }
  if (body.includes('\0')) return SkipReason.BINARY;

  const tokens = /b?'(?:[^'\\\n]|\\.)'|"(?:[^"\\\n]|\\.)*"|--[^\n]*|\{-|-\}|[(){}[\]⦃⦄]/gu;
  const expectedClosers: string[] = [];
  let source = '';
  let copied = 0;
  for (let match = tokens.exec(body); match; match = tokens.exec(body)) {
    const token = match[0];
    if (token === '{-' || token.startsWith('--')) {
      const end = token === '{-' ? blockCommentEnd(body, tokens.lastIndex) : tokens.lastIndex;
      if (end === undefined) return SkipReason.UNBALANCED;

      const comment = body.slice(match.index, end);
      source += body.slice(copied, match.index) + comment.replace(/[^\n]/g, ' ');
      copied = end;
      tokens.lastIndex = end;
      continue;
    }

    const opener = OPENERS.indexOf(token);
    if (opener >= 0) {
      expectedClosers.push(CLOSERS[opener]);
    } else if (CLOSERS.includes(token) && expectedClosers.pop() !== token) {
      return SkipReason.UNBALANCED;
    }
  }
  if (expectedClosers.length > 0) return SkipReason.UNBALANCED;

  source += body.slice(copied);
  return { body, source };
}

/** Block comments nest. */
function blockCommentEnd(body: string, start: number): number | undefined {
  const delimiters = /\{-|-\}/g;
  delimiters.lastIndex = start;
  let depth = 1;
  while (depth > 0) {
    const delimiter = delimiters.exec(body);
    if (!delimiter) return undefined;
    depth += delimiter[0] === '{-' ? 1 : -1;
  }

  return delimiters.lastIndex;
}
