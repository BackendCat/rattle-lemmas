/**
 * Resolves the names in a statement to the definitions that the AnTT compiler found for them.
 * @module
 */

import assert from 'node:assert/strict';
import { readFileSync, realpathSync } from 'node:fs';
import type { Registry, Upstream } from '../../cli/catalog/card.mts';
import { plainName, readHeads, stripComments } from '../shared/declarations.mts';

/** One item of the `antt tokens` output. */
export interface Token {
  line: number;
  column: number;
  token: { kind: string; text: string };
  hover: { declared: string } | null;
  definitions: Location[];
}

interface Location {
  in: 'file' | 'prelude';
  file: string;
  line: number;
  column: number;
  end_column: number;
}

/** Shared by all modules of one compiler run. */
export interface ReferenceContext {
  /** The module of each source file, by real path. */
  readonly owners: Map<string, string>;

  /** The lines of the files that were read so far. */
  readonly sources: Map<string, string[]>;

  /** Where each name was defined, to detect two definitions with one name. */
  readonly sites: Map<string, string>;
}

const globalKinds = new Set([
  'definition',
  'data-type',
  'record',
  'constructor',
  'operator-part',
  'field',
  'projection',
]);
const localKinds = new Set([
  'keyword',
  'binder',
  'variable',
  'level',
  'dimension',
  'numeral',
  'string',
]);

/** Returns the sorted names in the statement of each card of one module, by card id. */
export function statementReferences(
  context: ReferenceContext,
  path: string,
  cards: (Registry | Upstream)[],
  tokens: Token[],
): Map<string, string[]> {
  const source = stripComments(linesOf(context, path).join('\n'));
  const heads = new Map(readHeads(source).map((head) => [head.line, head]));
  const expected = new Map<string, string[]>();

  for (const card of cards) {
    const head = heads.get(card.line);
    assert.ok(head && head.name === card.name, card.id);
    const declaration = tokens.find(
      ({ line, token }) =>
        line === card.line && token.kind === 'definition' && token.text === card.name,
    );
    assert.ok(declaration, card.id);

    const names = new Set<string>();
    const used = tokens.filter((site) =>
      head.ranges.some((range) => range.line <= site.line && site.line <= range.end),
    );
    for (const site of used) {
      const { kind, text } = site.token;
      if (site === declaration || localKinds.has(kind)) continue;
      assert.ok(globalKinds.has(kind), `${card.id} unexpected token ${kind}`);
      if (isTuplePosition(site)) continue;

      const isPrelude = site.hover?.declared.startsWith('(prelude) ');
      const count = site.definitions.length;
      assert.ok(count === 1 || (count === 0 && isPrelude), `${card.id} ${text}`);
      names.add(referenceKey(context, card.module, site));
    }
    expected.set(card.id, [...names].sort());
  }
  return expected;
}

// Tuple positions have a type, but no named definition.
function isTuplePosition({ token, definitions }: Token): boolean {
  return token.kind === 'projection' && definitions.length === 0 && /^\.\d+$/.test(token.text);
}

// Check AnTT's qualified hover against its go-to-definition location.
// Columns count Unicode scalars, including in files reached via symlinks.
function referenceKey(context: ReferenceContext, module: string, site: Token): string {
  const declared = site.hover?.declared;
  assert.ok(declared, `${module}:${site.line}`);
  const match = /^(?:\((\S+)\) )?(\S+)/.exec(declared);
  assert.ok(match, declared);
  const [, qualifier = module, name] = match;
  const owner = qualifier === 'prelude' ? 'Prim' : qualifier;
  let record = /\brecord (\S+)/.exec(declared)?.[1];

  const [location] = site.definitions;
  if (location?.in === 'file') {
    const file = realpathSync(location.file);
    assert.equal(context.owners.get(file), owner, declared);
    const source = linesOf(context, file);

    // Local projections can omit the parent in the hover. Recover the
    // record at the definition site, never from the use site's spelling.
    if (!record && (site.token.kind === 'projection' || site.token.kind === 'field')) {
      record = recordAt(source, location.line);
      assert.ok(record, declared);
    }

    const characters = Array.from(source[location.line - 1]);
    const defined = characters.slice(location.column - 1, location.end_column - 1).join('');
    assert.equal(defined, name, declared);
  } else {
    assert.ok(owner === 'Prim' || owner.startsWith('Prim.'), declared);
  }

  const key = [owner, record, plainName(name)].filter(Boolean).join('.');
  if (location) {
    const definition = `${owner}:${location.line}:${location.column}`;
    const known = context.sites.get(key) ?? definition;
    assert.equal(known, definition, `Ambiguous definition ${key}`);
    context.sites.set(key, definition);
  }
  return key;
}

// The nearest record that starts at or above the line.
function recordAt(source: string[], line: number): string | undefined {
  for (let index = line - 1; index >= 0; index--) {
    const record = /^\s*(?:pub )?record (\S+)/.exec(source[index])?.[1];
    if (record) return record;
  }
  return undefined;
}

function linesOf({ sources }: ReferenceContext, path: string): string[] {
  const lines = sources.get(path) ?? readFileSync(path, 'utf8').split('\n');
  sources.set(path, lines);
  return lines;
}
