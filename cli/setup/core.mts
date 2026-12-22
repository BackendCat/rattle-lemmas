import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { CHECKOUT, ROOT } from '../paths.mts';

export const VENDOR_DIRECTORY = join(ROOT, 'src/Vendor');

export function verifyVendor(directory: string, expected: Map<string, string>) {
  const missing = new Set(expected.keys());
  for (const entry of readdirSync(directory, { recursive: true, withFileTypes: true })) {
    if (entry.isDirectory()) continue;
    const path = join(entry.parentPath, entry.name);
    const name = relative(directory, path);
    const source = expected.get(name);
    if (
      !entry.isFile() ||
      source === undefined ||
      !readFileSync(path).equals(Buffer.from(source))
    ) {
      throw new Error(`Unexpected or changed vendored file: ${name}`);
    }
    missing.delete(name);
  }
  if (missing.size > 0) throw new Error(`Missing vendored files: ${[...missing].join(', ')}`);
}

function header(source: string, path: string) {
  const [copyright, licence] = source.split('\n', 2);
  if (
    !copyright.startsWith('-- Copyright ') ||
    licence !== '-- SPDX-License-Identifier: Apache-2.0'
  ) {
    throw new Error(`Review the upstream licence for ${path}`);
  }
  return [copyright, licence, `-- Extracted from ${path}`].join('\n');
}

// Like rattle/reference/mounts, expose only the closure of the definitions
// standalone AnTT needs. Copy the actual declarations, including equations.
export function extractCore(directory = CHECKOUT) {
  const files = new Map<string, string>();
  const core = 'Rattle/core/specs/';
  files.set('Lib.antt', 'pub mod Rattle\npub mod RattleGenerated\n');
  files.set('Rattle/Lib.antt', 'pub mod core\n');
  files.set('Rattle/core/Lib.antt', 'pub mod specs\n');

  function extract(area: string, imports: string[], names: string[]) {
    const path = `rattle/library/core/specs/${area}.antt`;
    const source = readFileSync(join(directory, path), 'utf8');
    const lines = source.split('\n');
    const blocks = source.split('\n\n');
    const definitions = names.map((name) => {
      const block = blocks.find(
        (b) => b.includes(`pub ${name} :`) || b.includes(`pub data ${name} :`),
      );
      if (!block) throw new Error(`Missing ${name} in ${path}`);
      return block;
    });
    const uses = lines.filter(
      (line) => imports.includes(line.split(' ')[1]) && line.startsWith('from '),
    );
    files.set(
      `${core + area}.antt`,
      `${[header(source, path), uses.join('\n'), ...definitions].join('\n\n')}\n`,
    );
  }

  files.set(`${core}Lib.antt`, 'pub mod Numbers\npub mod Text\npub mod Traits\n');
  files.set(`${core}Numbers.antt`, 'pub mod Bits\npub mod Decimal\n');
  files.set(`${core}Text.antt`, 'pub mod Utf8\n');
  files.set(`${core}Traits.antt`, 'pub mod Cmp\n');
  extract(
    'Numbers/Bits',
    ['Prim.Native.Nat', 'native.List', 'std.List'],
    ['little_endian', 'big_endian', 'of_little_endian', 'of_big_endian', 'count_ones'],
  );
  extract(
    'Text/Utf8',
    ['Prim.Native.Nat', 'native.Bool', 'std.Bool', 'std.List'],
    ['last_bits', 'encode', 'encode_all'],
  );
  extract(
    'Numbers/Decimal',
    ['Prim.Native.Nat', 'native.Bool', 'std.Bool', 'std.List'],
    ['digit', 'digits_within'],
  );
  extract(
    'Traits/Cmp',
    ['Prim.Native.Nat', 'native.Bool', 'std.Bool'],
    ['Ordering', 'by_tests', 'nat_cmp'],
  );

  // Preserve Prelude-qualified statement names without mounting the compiler.
  const path = 'rattle/logic/generated/src/Prelude.antt';
  const source = readFileSync(join(directory, path), 'utf8');
  const exports = source.match(
    /^pub from (?:Prim\.Native\.Nat|native\.\w+|std\.\w+) use.*(?:\n .*)*/gm,
  );
  if (!exports?.length) throw new Error('Missing Prelude exports');
  files.set('RattleGenerated/Lib.antt', 'pub mod Prelude\n');
  files.set('RattleGenerated/Prelude.antt', `${[header(source, path), ...exports].join('\n')}\n`);
  return files;
}
