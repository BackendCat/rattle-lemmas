/**
 * The few definitions of Rattle's core specs that the lemmas mention. They are vendored in
 * `src/Vendor`, because plain AnTT projects do not have the specs. This module extracts them
 * from a checkout and checks that the vendored files are the same.
 * @module
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { CHECKOUT, ROOT } from '../paths.mts';

export const VENDOR_DIRECTORY = join(ROOT, 'src/Vendor');

/** What to take from one file of the core specs. */
interface Extract {
  readonly file: string;
  readonly imports: readonly string[];
  readonly definitions: readonly string[];
}

const EXTRACTS: readonly Extract[] = [
  {
    file: 'Numbers/Bits',
    imports: ['Prim.Native.Nat', 'native.List', 'std.List'],
    definitions: ['little_endian', 'big_endian', 'of_little_endian', 'of_big_endian', 'count_ones'],
  },
  {
    file: 'Text/Utf8',
    imports: ['Prim.Native.Nat', 'native.Bool', 'std.Bool', 'std.List'],
    definitions: ['last_bits', 'encode', 'encode_all'],
  },
  {
    file: 'Numbers/Decimal',
    imports: ['Prim.Native.Nat', 'native.Bool', 'std.Bool', 'std.List'],
    definitions: ['digit', 'digits_within'],
  },
  {
    file: 'Traits/Cmp',
    imports: ['Prim.Native.Nat', 'native.Bool', 'std.Bool'],
    definitions: ['Ordering', 'by_tests', 'nat_cmp'],
  },
];

/** The compiler's prelude, for statements that name a definition through it. */
const PRELUDE = 'rattle/logic/generated/src/Prelude.antt';
const PRELUDE_EXPORTS = /^pub from (?:Prim\.Native\.Nat|native\.\w+|std\.\w+) use.*(?:\n .*)*/gm;

/** Returns the contents of each vendored file by its path in `src/Vendor`. */
export function extractCore(checkout = CHECKOUT): Map<string, string> {
  const files = new Map([
    ['Lib.antt', 'pub mod Rattle\npub mod RattleGenerated\n'],
    ['Rattle/Lib.antt', 'pub mod core\n'],
    ['Rattle/core/Lib.antt', 'pub mod specs\n'],
    ['Rattle/core/specs/Lib.antt', 'pub mod Numbers\npub mod Text\npub mod Traits\n'],
    ['Rattle/core/specs/Numbers.antt', 'pub mod Bits\npub mod Decimal\n'],
    ['Rattle/core/specs/Text.antt', 'pub mod Utf8\n'],
    ['Rattle/core/specs/Traits.antt', 'pub mod Cmp\n'],
    ['RattleGenerated/Lib.antt', 'pub mod Prelude\n'],
    ['RattleGenerated/Prelude.antt', extractPrelude(checkout)],
  ]);
  for (const extract of EXTRACTS) {
    files.set(`Rattle/core/specs/${extract.file}.antt`, extractSpecs(checkout, extract));
  }

  return files;
}

/** Copies whole declarations, equations included, so that they stay the ones of Rattle. */
function extractSpecs(checkout: string, { file, imports, definitions }: Extract): string {
  const path = `rattle/library/core/specs/${file}.antt`;
  const source = readFileSync(join(checkout, path), 'utf8');

  const uses = source.split('\n').filter((line) => {
    const [keyword, module] = line.split(' ');
    return keyword === 'from' && imports.includes(module);
  });
  const blocks = source.split('\n\n');
  const declarations = definitions.map((name) => {
    const heads = [`pub ${name} :`, `pub data ${name} :`];
    const block = blocks.find((text) => heads.some((head) => text.includes(head)));
    if (!block) throw new Error(`Missing ${name} in ${path}`);
    return block;
  });
  return `${[attribution(source, path), uses.join('\n'), ...declarations].join('\n\n')}\n`;
}

function extractPrelude(checkout: string): string {
  const source = readFileSync(join(checkout, PRELUDE), 'utf8');
  const exports = source.match(PRELUDE_EXPORTS);
  if (!exports) throw new Error('Missing Prelude exports');
  return `${[attribution(source, PRELUDE), ...exports].join('\n')}\n`;
}

/** Keeps the notices of the source file. Other terms than the known ones need a review. */
function attribution(source: string, path: string): string {
  const [copyright, licence] = source.split('\n', 2);
  const isKnown =
    copyright.startsWith('-- Copyright ') && licence === '-- SPDX-License-Identifier: Apache-2.0';
  if (!isKnown) throw new Error(`Review the upstream licence for ${path}`);
  return `${copyright}\n${licence}\n-- Extracted from ${path}`;
}

/** Checks that a directory has exactly the expected files, byte for byte. */
export function verifyVendor(directory: string, expected: ReadonlyMap<string, string>) {
  const missing = new Set(expected.keys());
  for (const entry of readdirSync(directory, { recursive: true, withFileTypes: true })) {
    if (entry.isDirectory()) continue;

    const path = join(entry.parentPath, entry.name);
    const name = relative(directory, path);
    const source = expected.get(name);
    // A symbolic link is not a file here, even when its target has the right bytes.
    const isSame = entry.isFile() && source !== undefined && readFileSync(path, 'utf8') === source;
    if (!isSame) throw new Error(`Unexpected or changed vendored file: ${name}`);
    missing.delete(name);
  }
  if (missing.size > 0) {
    throw new Error(`Missing vendored files: ${[...missing].join(', ')}`);
  }
}
