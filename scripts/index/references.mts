import assert from 'node:assert/strict';
import { readFileSync, realpathSync } from 'node:fs';
import type { Registry, Upstream } from '../../cli/catalog/card.mts';
import { harvest, stripComments } from './declarations.mts';

interface Location {
  in: 'file' | 'prelude';
  file: string;
  line: number;
  column: number;
  end_column: number;
}

export interface Token {
  line: number;
  column: number;
  token: { kind: string; text: string };
  hover: { declared: string } | null;
  definitions: Location[];
}

const globals = new Set([
  'definition',
  'data-type',
  'record',
  'constructor',
  'operator-part',
  'field',
  'projection',
]);
const local = new Set(['keyword', 'binder', 'variable', 'level', 'dimension', 'numeral', 'string']);

export function statementReferences(files: Map<string, string>) {
  const sources = new Map<string, string[]>();
  const sites = new Map<string, string>();
  function lines(path: string) {
    if (!sources.has(path)) sources.set(path, readFileSync(path, 'utf8').split('\n'));
    return sources.get(path)!;
  }

  // Check AnTT's qualified hover against its go-to-definition location.
  // Columns count Unicode scalars, including in files reached via symlinks.
  function reference(module: string, t: Token) {
    const declared = t.hover?.declared;
    assert.ok(declared, `${module}:${t.line}`);
    const match = /^(?:\((\S+)\) )?(\S+)/.exec(declared);
    assert.ok(match, declared);
    const owner = match[1] === 'prelude' ? 'Prim' : (match[1] ?? module);
    const name = match[2];
    let record = /\brecord (\S+)/.exec(declared)?.[1];
    const location = t.definitions[0];
    if (location?.in === 'file') {
      const file = realpathSync(location.file);
      assert.equal(files.get(file), owner, declared);
      const source = lines(file);
      // Local projections can omit the parent in the hover. Recover the
      // record at the definition site, never from the use site's spelling.
      if (!record && (t.token.kind === 'projection' || t.token.kind === 'field')) {
        for (let i = location.line - 1; i >= 0 && !record; i--) {
          record = /^\s*(?:pub )?record (\S+)/.exec(source[i])?.[1];
        }
        assert.ok(record, declared);
      }
      const row = Array.from(source[location.line - 1]);
      assert.equal(
        row.slice(location.column - 1, location.end_column - 1).join(''),
        name,
        declared,
      );
    } else {
      assert.ok(owner === 'Prim' || owner.startsWith('Prim.'), declared);
    }
    const key = [owner, record, name.replaceAll('\u25cc', '')].filter(Boolean).join('.');
    if (location) {
      const site = `${owner}:${location.line}:${location.column}`;
      assert.equal(sites.get(key) ?? site, site, `Ambiguous definition ${key}`);
      sites.set(key, site);
    }
    return key;
  }

  return (path: string, cards: (Registry | Upstream)[], tokens: Token[]) => {
    const heads = new Map(harvest(stripComments(lines(path).join('\n'))).map((h) => [h.line, h]));
    const byLine = new Map<number, Token[]>();
    for (const token of tokens) {
      if (!byLine.has(token.line)) byLine.set(token.line, []);
      byLine.get(token.line)!.push(token);
    }
    const expected = new Map<string, string[]>();
    for (const card of cards) {
      const head = heads.get(card.line);
      assert.ok(head && head.name === card.name, card.id);
      const declaration = byLine
        .get(card.line)
        ?.find((t) => t.token.kind === 'definition' && t.token.text === card.name);
      assert.ok(declaration, card.id);
      const names = new Set<string>();
      for (const { line, end } of head.ranges) {
        for (let i = line; i <= end; i++) {
          for (const t of byLine.get(i) ?? []) {
            if (t === declaration || local.has(t.token.kind)) continue;
            assert.ok(globals.has(t.token.kind), `${card.id} unexpected token ${t.token.kind}`);
            // Tuple positions have a type, but no named definition.
            if (
              t.token.kind === 'projection' &&
              t.definitions.length === 0 &&
              /^\.\d+$/.test(t.token.text)
            ) {
              continue;
            }
            assert.ok(
              t.definitions.length === 1 ||
                (t.definitions.length === 0 && t.hover?.declared.startsWith('(prelude) ')),
              `${card.id} ${t.token.text}`,
            );
            names.add(reference(card.module, t));
          }
        }
      }
      expected.set(card.id, [...names].sort());
    }
    return expected;
  };
}
