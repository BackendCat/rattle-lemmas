/**
 * Takes a proof from another repository into this library: selects its family in the queue,
 * reads it at its pinned commit together with the licence, and writes it as a declaration.
 * @module
 */

import {
  applicationsOf,
  IdPrefix,
  Kind,
  type Lemma,
  Licence,
  ownerCount,
} from '../../cli/catalog/card.mts';
import { signature } from '../../cli/catalog/fingerprint.mts';
import { validateRepo } from '../../cli/catalog/retirements.mts';
import { tokens } from '../../cli/catalog/syntax.mts';
import { UPSTREAM } from '../../cli/paths.mts';
import { extract, FamilyStatus, parseFile, proofBlock, type Queued } from '../harvest/candidates.mts';
import { github } from '../harvest/github.mts';
import { classify, fileLicence, isLicenceFile, isPermissive } from '../harvest/licence.mts';
import { queueWitnesses } from '../harvest/review.mts';
import type { Snapshot } from '../harvest/reviewed-families.mts';
import { areaOf } from '../index/index-ecosystem.mts';
import { authorLine } from '../index/registry.mts';
import { definitions, type Head, plainName, readHeads } from '../shared/declarations.mts';

const OBJECT_ID = /^[a-f0-9]{40}(?:[a-f0-9]{24})?$/;
const TREE_MODE = '040000';
const FILE_MODE = '100';

/** Modules of the library that hold no lemmas of their own. */
const RESERVED_AREAS = ['Prelude', 'Lib', 'Vendor'];

export function select(queue: Queued[], key: string, cards: Lemma[], retired: string[]): Queued {
  const rows = key ? queue.filter((row) => row.fingerprint.startsWith(key)) : [];
  if (rows.length !== 1) {
    throw new Error('Expected one family fingerprint or unique prefix');
  }

  const [row] = rows;
  const { fingerprint, status, statement, source, target } = row;
  if (retired.includes(fingerprint)) {
    throw new Error('Family is retired');
  }
  if (
    (status !== FamilyStatus.NEW && status !== FamilyStatus.KNOWN) ||
    !statement ||
    !isPermissive(source.licence)
  ) {
    throw new Error('Expected an unpromoted family with a permissive source');
  }

  const isIndexed = cards.some(
    (card) => card.fingerprint === fingerprint && (card.kind !== Kind.LINK_ONLY || card.library),
  );
  const isApplied = cards
    .flatMap(applicationsOf)
    .some((application) => application.fingerprint === fingerprint);
  if (target || isIndexed || isApplied) {
    throw new Error('Family already has an indexed answer');
  }
  return row;
}

/** The text that this repository has to add for a proof under an Apache or MIT licence. */
export interface Attribution {
  file: string;
  text: string;
  notices: string[];
}

export async function readWitness({ source }: Queued, request = github) {
  const { repo, commit, path } = source;
  const base = `repos/${validateRepo(repo)}/git/`;
  if (!OBJECT_ID.test(commit) || /[\r\n\0]/.test(path) || !path.endsWith('.antt')) {
    throw new Error('Invalid witness location');
  }

  const { file, licence, notices } = await findWitness(base, commit, path, request);
  if (!licence) throw new Error('Missing or ambiguous licence text');
  const terms = decode(await readBlob(base, licence, request));
  const fallback = classify(terms);
  if (fallback !== Licence.MIT && fallback !== Licence.APACHE) {
    throw new Error('Unsupported licence text');
  }

  const isMit = fallback === Licence.MIT;
  const noticeFiles = isMit ? [] : notices;
  const noticeTexts = await Promise.all(
    noticeFiles.map(async (notice) => decode(await readBlob(base, notice, request))),
  );
  const texts = isMit ? [terms] : noticeTexts;
  if (texts.length === 0 || texts.some((text) => !text || text.includes('\0'))) {
    throw new Error('Missing or invalid NOTICE');
  }

  const attribution: Attribution = {
    file: isMit ? 'docs/MIT-notices.txt' : 'NOTICE',
    text: `${repo} at ${commit}\n${texts.join('\n\n')}`,
    notices: noticeTexts,
  };
  return { input: await readBlob(base, file, request), fallback, attribution };
}

interface TreeEntry {
  path: string;
  mode: string;
  sha: string;
}

/**
 * Recursive trees can be truncated. Walk only the directories containing
 * the proof and keep the closest licence, including ambiguous overrides.
 */
async function findWitness(base: string, commit: string, path: string, request: typeof github) {
  const notices: TreeEntry[] = [];
  let licence: TreeEntry | undefined;
  let file: TreeEntry | undefined;
  for (const part of path.split('/')) {
    if (file && file.mode !== TREE_MODE) throw new Error('Expected source directory');

    const response = await request(`${base}trees/${file?.sha ?? commit}`);
    const { tree, truncated }: { tree: TreeEntry[]; truncated: boolean } = await response.json();
    if (truncated) throw new Error('Incomplete source tree');

    notices.push(...tree.filter((entry) => /^notice(?:\.txt|\.md)?$/i.test(entry.path)));
    const licences = tree.filter((entry) => isLicenceFile(entry.path));
    if (licences.length > 0) {
      licence = licences.length === 1 ? licences[0] : undefined;
    }

    file = tree.find((entry) => entry.path === part);
    if (!file || !OBJECT_ID.test(file.sha)) throw new Error('Missing source path');
  }

  if (!file) throw new Error('Missing source path');
  return { file, licence, notices };
}

async function readBlob(base: string, { mode, sha }: TreeEntry, request: typeof github) {
  if (!mode.startsWith(FILE_MODE) || !OBJECT_ID.test(sha)) {
    throw new Error('Missing blob');
  }
  const response = await request(`${base}blobs/${sha}`, 'application/vnd.github.raw+json');
  return Buffer.from(await response.arrayBuffer());
}

function decode(bytes: Buffer): string {
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes).trim();
}

/** A verified proof, ready to go into a file of the library. */
interface Prepared {
  area: string;
  id: string;
  snapshot: Snapshot;

  /** The declaration under its Author line, after the helpers that it needs. */
  declaration: string;

  /** The file that it comes from, for its imports. */
  source: string;

  licence: string | null;
}

export function prepare(
  row: Queued,
  input: Buffer,
  fallback: string | null,
  helpers: string[] = [],
  destination?: string,
): Prepared {
  const { source, witnesses, owners } = row;
  const { line, licence } = source;
  const parsed = parseFile(input);
  if (
    typeof parsed === 'string' ||
    fallback !== licence ||
    !isPermissive(licence) ||
    fileLicence(parsed.body, fallback) !== licence
  ) {
    throw new Error('Cannot verify source or licence');
  }

  const heads = readHeads(parsed.source);
  const head = heads.find((candidate) => candidate.line === line);
  // The name goes into an id and an import, so it cannot be an operator.
  if (!head || head.statement !== row.statement || !/^[\p{L}\p{N}_?'!-]+$/u.test(head.name)) {
    throw new Error('Missing or changed declaration');
  }

  const fact = signature(head.statement, definitions(parsed.source, 'local'));
  const sources = [source, ...witnesses];
  if (fact.fingerprint !== row.fingerprint || owners < 2 || ownerCount(sources) !== owners) {
    throw new Error('Changed fingerprint or evidence');
  }
  const selected = extract(parsed, source).find((item) => item.source.line === line);
  if (!selected || selected.proof !== queueWitnesses(row)[0].proof) {
    throw new Error('Changed proof digest for the selected source');
  }
  const snapshot: Snapshot = {
    id: `${IdPrefix.HARVEST}${row.fingerprint}`,
    upstream: UPSTREAM,
    ...fact,
    sources,
    witness: 0,
    also_proved_by: owners,
    expected: null,
  };

  const usesPrelude =
    fact.names.some((name) => name.startsWith('RattleGenerated.Prelude.')) ||
    /^(?:pub )?from RattleGenerated\.Prelude use\s/m.test(parsed.source);
  const area = destination ?? areaOf(fact.names);
  const needsChoice = usesPrelude && destination === undefined;
  if (needsChoice || !/^[A-Z][A-Za-z0-9_]*$/.test(area) || RESERVED_AREAS.includes(area)) {
    throw new Error('Choose a reviewed destination with --module Area, e.g. --module Nat');
  }

  const lines = parsed.source.split('\n');
  const dependencies = helpers.map((name) => earlierHelper(name, heads, line));
  const declaration = [
    ...dependencies.map((helper) => attributed(helper, lines, row, '')),
    attributed(head, lines, row, 'pub '),
  ].join('\n\n');

  const id = `rattle_lemmas.${area}.${head.name}`;
  return {
    area,
    id,
    snapshot,
    declaration,
    source: parsed.source,
    licence,
  };
}

function earlierHelper(name: string, heads: Head[], line: number): Head {
  const matches = heads.filter(
    (head) => head.name === name && head.line < line && head.context.length === 0,
  );
  if (matches.length !== 1) throw new Error(`Expected one earlier helper: ${name}`);
  return matches[0];
}

/** The proof under its Author line, inside the anonymous modules whose parameters it uses. */
function attributed(head: Head, lines: string[], { source }: Queued, visibility: string): string {
  const block = proofBlock(lines, head).replace(/^(?:private |pub )?/, visibility);
  let text = `${authorLine({ ...source, line: head.line })}\n${block}`;
  for (const context of head.context.toReversed()) {
    if (/^mod(?:ule)? _ .* where$/.test(context)) {
      text = `${context}\n${text.replace(/^./gm, '  $&')}`;
    }
  }
  return text;
}

/** The text of a library file with the declaration at its end. */
export function appendDeclaration(existing: string, prepared: Prepared): string {
  const { area, declaration, source, licence } = prepared;
  const imports = importsFor(declaration, source, existing);
  const updated = insertImports(mixLicences(existing, licence), imports, area);
  const newHeader = [`-- SPDX-License-Identifier: ${licence}`, imports].filter(Boolean).join('\n');
  const header = updated.trimEnd() || newHeader;
  return `${header}\n\n${declaration}\n`;
}

/** One licence cannot stand for the whole file once it holds a proof under another one. */
function mixLicences(text: string, licence: string | null): string {
  const spdx = /^-- SPDX-License-Identifier: (MIT|Apache-2.0)$/m;
  const original = text.match(spdx)?.[1];
  if (!original || original === licence) return text;

  return text.replace(
    spdx,
    '-- Each Author line identifies the licence of the following declaration ' +
      `(MIT or Apache-2.0). Other code is ${original}.`,
  );
}

function insertImports(text: string, imports: string, area: string): string {
  if (!imports || !text) return text;

  // A new import may rely on an alias already in the file.
  const lastAlias = [...text.matchAll(/^use rattle_lemmas\.Vendor\.\w+\n/gm)].at(-1);
  const position = lastAlias ? lastAlias.index + lastAlias[0].length : text.search(/^[^-\s]/m);
  if (position < 0) throw new Error(`No module header in ${area}`);
  return `${text.slice(0, position)}${imports}\n${text.slice(position)}`;
}

/** The import lines of the source that the declaration needs and the file does not have. */
function importsFor(declaration: string, source: string, existing: string): string {
  const known = definitions(existing);
  const used = new Set(tokens(declaration));
  if (used.has('[')) {
    used.add('[]');
    used.add('∷'); // U+2237, the list constructor
  }

  const lines: string[] = [];
  const pattern =
    /^(?:pub )?from ((?:std|native|Prim|RattleGenerated|Rattle\.core)\.[\w.]+) use[ \t]*([^\n]*(?:\n[ \t]+[^\n]*)*)/gm;
  for (const [, module, imported] of source.matchAll(pattern)) {
    const needed: string[] = [];
    for (const entry of imported.split(',')) {
      const plain = plainName(entry.trim());
      const [name, alias = name] = plain.split(/\s+as\s+/);
      if (!alias || !used.has(alias) || known.has(alias)) continue;
      needed.push(entry.trim());
      known.set(alias, `${module}.${name}`);
    }
    if (needed.length > 0) {
      lines.push(`from ${module} use ${needed.join(', ')}`);
    }
  }

  const present = new Set(existing.split('\n'));
  for (const namespace of ['Rattle', 'RattleGenerated']) {
    const alias = `use rattle_lemmas.Vendor.${namespace}`;
    const isUsed = lines.some((line) => line.startsWith(`from ${namespace}.`));
    if (isUsed && !present.has(alias)) {
      lines.unshift(alias);
    }
  }

  return lines.join('\n');
}
