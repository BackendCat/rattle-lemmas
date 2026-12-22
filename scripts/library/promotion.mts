import {
  applicationsOf,
  Kind,
  type Lemma,
  Licence,
  ownerCount,
  signature,
} from '../../cli/catalog/card.mts';
import { validateRepo } from '../../cli/catalog/retirements.mts';
import { UPSTREAM } from '../../cli/paths.mts';
import { tokens } from '../../cli/query/syntax.mts';
import { FamilyStatus, parseFile, proofBlock, type Queued } from '../harvest/candidates.mts';
import { github } from '../harvest/github.mts';
import { classify, fileLicence, licenceFile, PERMISSIVE } from '../harvest/licence.mts';
import { definitions, harvest } from '../index/declarations.mts';
import { areaOf, type Snapshot } from '../index/index-ecosystem.mts';

export function select(queue: Queued[], key: string, cards: Lemma[], retired: string[]) {
  const rows = queue.filter((row) => key && row.fingerprint.startsWith(key));
  if (rows.length !== 1) throw new Error('Expected one family fingerprint or unique prefix');
  const row = rows[0];
  if (retired.includes(row.fingerprint)) throw new Error('Family is retired');
  if (
    (row.status !== FamilyStatus.NEW && row.status !== FamilyStatus.KNOWN) ||
    !row.statement ||
    !PERMISSIVE.has(row.source.licence ?? '')
  ) {
    throw new Error('Expected an unpromoted family with a permissive source');
  }
  if (
    row.target ||
    cards.some(
      (c) =>
        (c.fingerprint === row.fingerprint && (c.kind !== Kind.LINK_ONLY || c.library)) ||
        applicationsOf(c).some((a) => a.fingerprint === row.fingerprint),
    )
  ) {
    throw new Error('Family already has an indexed answer');
  }
  return row;
}

interface Entry {
  path: string;
  mode: string;
  sha: string;
}

// Recursive trees can be truncated. Walk only the directories containing
// the proof and keep the closest licence, including ambiguous overrides.
export async function readWitness({ source: { repo, commit, path } }: Queued, request = github) {
  const base = `repos/${validateRepo(repo)}/git/`;
  const object = /^[a-f0-9]{40}(?:[a-f0-9]{24})?$/;
  if (!object.test(commit) || /[\r\n\0]/.test(path) || !path.endsWith('.antt')) {
    throw new Error('Invalid witness location');
  }
  async function blob(entry: Entry) {
    if (!entry.mode.startsWith('100') || !object.test(entry.sha)) throw new Error('Missing blob');
    const source = await request(`${base}blobs/${entry.sha}`, 'application/vnd.github.raw+json');
    return Buffer.from(await source.arrayBuffer());
  }
  let id = commit;
  let licence: Entry | undefined;
  const notices: Entry[] = [];
  const parts = path.split('/');
  for (const [i, part] of parts.entries()) {
    const response = await request(`${base}trees/${id}`);
    const { tree, truncated }: { tree: Entry[]; truncated: boolean } = await response.json();
    if (truncated) throw new Error('Incomplete source tree');
    notices.push(...tree.filter((e) => /^notice(?:\.txt|\.md)?$/i.test(e.path)));
    const licences = tree.filter((e) => licenceFile(e.path));
    if (licences.length > 0) licence = licences.length === 1 ? licences[0] : undefined;
    const entry = tree.find((e) => e.path === part);
    if (!entry || !object.test(entry.sha)) throw new Error('Missing source path');
    if (i === parts.length - 1) {
      if (!licence) throw new Error('Missing or ambiguous licence text');
      const decode = (data: Buffer) =>
        new TextDecoder('utf-8', { fatal: true }).decode(data).trim();
      const terms = decode(await blob(licence));
      const fallback = classify(terms);
      if (fallback !== Licence.MIT && fallback !== Licence.APACHE) {
        throw new Error('Unsupported licence text');
      }
      const file = fallback === Licence.MIT ? 'docs/MIT-notices.txt' : 'NOTICE';
      const texts =
        fallback === Licence.MIT
          ? [terms]
          : await Promise.all(notices.map(async (n) => decode(await blob(n))));
      if (texts.length === 0 || texts.some((t) => !t || t.includes('\0'))) {
        throw new Error('Missing or invalid NOTICE');
      }
      const text = `${repo} at ${commit}\n${texts.join('\n\n')}`;
      const attribution = { file, text, notices: fallback === Licence.APACHE ? texts : [] };
      return { input: await blob(entry), fallback, attribution };
    }
    if (entry.mode !== '040000') throw new Error('Expected source directory');
    id = entry.sha;
  }
  throw new Error('Missing source path');
}

function imports(source: string, block: string, existing: string) {
  const known = definitions(existing);
  const used = new Set(tokens(block));
  if (used.has('[')) {
    used.add('[]');
    used.add('\u2237');
  }
  const lines = [];
  const pattern =
    /^(?:pub )?from ((?:std|native|Prim|RattleGenerated|Rattle\.core)\.[\w.]+) use[ \t]*([^\n]*(?:\n[ \t]+[^\n]*)*)/gm;
  for (const [, module, list] of source.matchAll(pattern)) {
    const items = [];
    for (const item of list.split(',')) {
      const [name, alias = name] = item
        .trim()
        .replaceAll('\u25cc', '')
        .split(/\s+as\s+/);
      if (!alias || !used.has(alias) || known.has(alias)) continue;
      items.push(item.trim());
      known.set(alias, `${module}.${name}`);
    }
    if (items.length > 0) lines.push(`from ${module} use ${items.join(', ')}`);
  }
  for (const namespace of ['Rattle', 'RattleGenerated']) {
    const alias = `use rattle_lemmas.Vendor.${namespace}`;
    if (
      lines.some((l) => l.startsWith(`from ${namespace}.`)) &&
      !existing.split('\n').includes(alias)
    ) {
      lines.unshift(alias);
    }
  }
  return lines.join('\n');
}

export function prepare(
  row: Queued,
  input: Buffer,
  fallback: string | null,
  helpers: string[] = [],
  destination?: string,
) {
  const parsed = parseFile(input);
  const { repo, commit, path, line, licence } = row.source;
  if (
    typeof parsed === 'string' ||
    fallback !== licence ||
    !PERMISSIVE.has(licence ?? '') ||
    fileLicence(parsed.body, fallback) !== licence
  ) {
    throw new Error('Cannot verify source or licence');
  }
  const heads = harvest(parsed.source);
  const head = heads.find((h) => h.line === line);
  if (!head || head.statement !== row.statement || !/^[\p{L}\p{N}_?'!-]+$/u.test(head.name)) {
    throw new Error('Missing or changed declaration');
  }
  const fact = signature(head.statement, definitions(parsed.source, 'local'));
  const sources = [row.source, ...row.witnesses];
  if (
    fact.fingerprint !== row.fingerprint ||
    row.owners < 2 ||
    ownerCount(sources) !== row.owners
  ) {
    throw new Error('Changed fingerprint or evidence');
  }
  const snapshot: Snapshot = {
    id: `harvest.${row.fingerprint}`,
    upstream: UPSTREAM,
    ...fact,
    sources,
    witness: 0,
    also_proved_by: row.owners,
    expected: null,
  };
  const prelude =
    fact.names.some((n) => n.startsWith('RattleGenerated.Prelude.')) ||
    /^(?:pub )?from RattleGenerated\.Prelude use\s/m.test(parsed.source);
  const area = destination ?? (prelude ? '' : areaOf(fact.names));
  if (!/^[A-Z][A-Za-z0-9_]*$/.test(area) || ['Prelude', 'Lib', 'Vendor'].includes(area)) {
    throw new Error('Choose a reviewed destination with --module Area, e.g. --module Nat');
  }
  const lines = parsed.source.split('\n');
  const dependencies = helpers.map((name) => {
    const matches = heads.filter((h) => h.name === name && h.line < line && h.context.length === 0);
    if (matches.length !== 1) throw new Error(`Expected one earlier helper: ${name}`);
    return matches[0];
  });
  const declaration = [...dependencies, head]
    .map((item) => {
      const visibility = item === head ? 'pub ' : '';
      const block = proofBlock(lines, item).replace(/^(?:private |pub )?/, visibility);
      const author =
        '-- Author: ' +
        repo +
        ' ' +
        commit +
        ' ' +
        path +
        ' (line ' +
        item.line +
        ', ' +
        licence +
        ')';
      let text = `${author}\n${block}`;
      for (const context of item.context.toReversed()) {
        if (/^mod(?:ule)? _ .* where$/.test(context)) {
          text = `${context}\n${text.replace(/^./gm, '  $&')}`;
        }
      }
      return text;
    })
    .join('\n\n');
  const append = (existing: string) => {
    let text = existing;
    const uses = imports(parsed.source, declaration, existing);
    const spdx = /^-- SPDX-License-Identifier: (MIT|Apache-2.0)$/m;
    const original = existing.match(spdx)?.[1];
    if (original && licence !== original) {
      text = text.replace(
        spdx,
        '-- Each Author line identifies the licence of the following declaration ' +
          `(MIT or Apache-2.0). Other code is ${original}.`,
      );
    }
    if (uses && text) {
      // A new import may rely on an alias already in the file.
      const lastAlias = [...text.matchAll(/^use rattle_lemmas\.Vendor\.\w+\n/gm)].at(-1);
      const at = lastAlias ? lastAlias.index + lastAlias[0].length : text.search(/^[^-\s]/m);
      if (at < 0) throw new Error(`No module header in ${area}`);
      text = `${text.slice(0, at)}${uses}\n${text.slice(at)}`;
    }
    const header =
      text.trimEnd() || [`-- SPDX-License-Identifier: ${licence}`, uses].filter(Boolean).join('\n');
    return `${[header, declaration].filter(Boolean).join('\n\n')}\n`;
  };
  return { area, snapshot, append, id: `rattle_lemmas.${area}.${head.name}` };
}
