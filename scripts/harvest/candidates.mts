import { createHash } from 'node:crypto';
import { Kind, type Lemma, type Recipe, type Source, signature } from '../../cli/catalog/card.mts';
import { clean, definitions, type Head, harvest } from '../index/declarations.mts';
import { fileLicence, permissive } from './licence.mts';
import { checkLocations, sourceLocation, witnessKey } from './review.mts';

export interface Candidate {
  fingerprint: string;
  statement: string | null;
  source: Source;
  length: number;
  proof: string;
}

// What became of a family, a statement proved by at least two owners.
export const FamilyStatus = {
  NEW: 'new',
  KNOWN: 'known',
  UPSTREAM: 'upstream',
  REGISTRY: 'registry',
  TACTIC: 'tactic',
  LINK_ONLY: 'link-only',
} as const;
export type FamilyStatus = (typeof FamilyStatus)[keyof typeof FamilyStatus];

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

export function proofBlock(lines: string[], head: Head) {
  const start = head.line - 1;
  const indent = lines[start].search(/\S/);
  let end = start + 1;
  for (; end < lines.length; end++) {
    const row = lines[end];
    const offset = row.search(/\S/);
    if (offset < 0 || offset > indent) continue;
    const first = row.trim().split(/\s/, 1)[0];
    if (offset < indent || ![head.name, '=', 'unfolding', ']'].includes(first)) break;
  }
  return lines
    .slice(start, end)
    .map((line) => line.slice(indent).trimEnd())
    .join('\n')
    .trimEnd();
}

export const SkipReason = {
  INVALID_UTF8: 'invalid-utf8',
  BINARY: 'binary',
  UNBALANCED: 'unbalanced',
  TOO_LARGE: 'too-large',
  SYMLINK: 'symlink',
} as const;
export type SkipReason = (typeof SkipReason)[keyof typeof SkipReason];

export function parseFile(input: Buffer) {
  let body: string;
  try {
    body = new TextDecoder('utf-8', { fatal: true }).decode(input);
  } catch {
    return SkipReason.INVALID_UTF8;
  }
  if (body.includes('\0')) return SkipReason.BINARY;
  let depth = 0;
  const close: string[] = [];
  const tokens =
    /b?'(?:[^'\\\n]|\\.)'|"(?:[^"\\\n]|\\.)*"|--[^\n]*|\{-|-\}|[(){}[\]\u2983\u2984]/gu;
  const comments = /\{-|-\}/g;
  let start = 0;
  let source = '';
  let balanced = true;
  for (let match = tokens.exec(body); match; match = tokens.exec(body)) {
    const c = match[0];
    if (c === '{-' || c.startsWith('--')) {
      if (c === '{-') {
        comments.lastIndex = tokens.lastIndex;
        depth = 1;
        while (depth) {
          const next = comments.exec(body);
          if (!next) return SkipReason.UNBALANCED;
          depth += next[0] === '{-' ? 1 : -1;
        }
        tokens.lastIndex = comments.lastIndex;
      }
      source +=
        body.slice(start, match.index) +
        body.slice(match.index, tokens.lastIndex).replace(/[^\n]/g, ' ');
      start = tokens.lastIndex;
      continue;
    }
    const open = '({[\u2983'.indexOf(c);
    if (open >= 0) {
      close.push(')}]\u2984'[open]);
    } else if (')}]\u2984'.includes(c) && close.pop() !== c) {
      balanced = false;
    }
  }
  source += body.slice(start);
  if (close.length > 0 || !balanced) return SkipReason.UNBALANCED;
  return { body, source };
}

const shared = /^(?:Prim|std|native|RattleGenerated\.Prelude|Rattle\.core)\./;
const builtins = new Set([
  '_',
  '\u00d7',
  '\u228e',
  '\u22a5',
  '\u22a4',
  '\u2261',
  '\u2115',
  'List',
  'Bool',
  'Option',
]);

export function extract(file: { body: string; source: string }, location: Omit<Source, 'line'>) {
  const { body, source } = file;
  const licence = fileLicence(body, location.licence);
  const names = definitions(source, 'local');
  for (const [, name] of source.matchAll(/^(?:private )?(\S+)\s*:/gm)) {
    names.set(name, `local.${name}`);
  }
  const lines = source.split('\n');
  const candidates: Candidate[] = [];
  for (const head of harvest(source)) {
    const fact = signature(head.statement, names);
    if (fact.names.some((n) => !shared.test(n) && !builtins.has(n) && !/^\$\d+\.\d*$/.test(n))) {
      continue;
    }
    const block = clean(proofBlock(lines, head));
    if (/(?:^|\s)\?\w*|\b(?:sorry|admit|axiom|unproved)\b/.test(block)) continue;
    const proof = block.slice(block.indexOf(' =') + 1);
    candidates.push({
      fingerprint: fact.fingerprint,
      statement: permissive.has(licence ?? '') ? fact.statement : null,
      source: { ...location, line: head.line, licence },
      length: block.length,
      proof: createHash('sha256').update(proof).digest('hex'),
    });
  }
  return candidates;
}

function compare(a: Candidate, b: Candidate) {
  const x = a.source;
  const y = b.source;
  const left = `${x.repo}/${x.path}`;
  const right = `${y.repo}/${y.path}`;
  return (
    Number(!a.statement) - Number(!b.statement) ||
    a.length - b.length ||
    (left < right ? -1 : left > right ? 1 : x.line - y.line)
  );
}

export function group(
  candidates: Candidate[],
  cards: Lemma[],
  baseline = new Set<string>(),
): Queued[] {
  checkLocations(candidates);
  const links = new Map(
    cards.flatMap((c) => ('witness' in c ? [[c.fingerprint, c] as const] : [])),
  );
  const registry = new Set(
    cards.filter((c) => c.kind === Kind.RATTLE_LEMMAS && !('proof' in c)).map((c) => c.fingerprint),
  );
  const upstream = new Set(cards.filter((c) => 'path' in c).map((c) => c.fingerprint));
  const families = new Map<string, Candidate[]>();
  const locations = new Set<string>();
  for (const candidate of candidates) {
    const location = sourceLocation(candidate.source);
    if (locations.has(location)) throw new Error('Duplicate source location');
    locations.add(location);
    const key = candidate.fingerprint;
    if (!families.has(key)) families.set(key, []);
    families.get(key)!.push(candidate);
  }
  const queue: Queued[] = [];
  for (const [fingerprint, rows] of families) {
    const owners = new Set(rows.map((c) => c.source.repo.split('/')[0].toLowerCase())).size;
    if (owners < 2 || new Set(rows.map((c) => c.proof)).size < 2) continue;
    const distinct = new Map<string, Candidate>();
    for (const row of rows.sort(compare)) {
      const key = witnessKey(row);
      if (!distinct.has(key)) distinct.set(key, row);
    }
    const copies = [...distinct.values()];
    const { source, statement } = copies[0];
    const link = links.get(fingerprint);
    const status = registry.has(fingerprint)
      ? FamilyStatus.REGISTRY
      : upstream.has(fingerprint)
        ? FamilyStatus.UPSTREAM
        : link || baseline.has(fingerprint)
          ? FamilyStatus.KNOWN
          : statement
            ? FamilyStatus.NEW
            : FamilyStatus.LINK_ONLY;
    const witnesses = copies.slice(1).map((row) => row.source);
    const proofs = copies.map((row) => row.proof);
    const row: Queued = { fingerprint, statement, owners, source, witnesses, proofs, status };
    if (link && status === FamilyStatus.KNOWN) {
      row.family = link.id;
      const target = link.library ?? ('declaration' in link ? link.declaration : undefined);
      if (target) row.target = target;
    }
    queue.push(row);
  }
  return queue.sort((a, b) => b.owners - a.owners || (a.fingerprint < b.fingerprint ? -1 : 1));
}
