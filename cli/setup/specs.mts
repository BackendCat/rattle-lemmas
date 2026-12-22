import { cpSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { CHECKOUT, readJson } from '../paths.mts';

export function prepareSpecs(specs: string, directory: string) {
  const crates = readdirSync(join(directory, 'rattle/library')).filter((c) => c !== 'third_party');
  const project = mountSpecs(specs, crates, directory);
  // Match rattle/reference/mounts/generate.sh for the one extracted enum
  // used by System.Io.Seeking and Buffers. Reject changes to its layout.
  const source = readFileSync(join(directory, 'rattle/library/std/src/io/seek.rt'), 'utf8');
  const fields = source
    .match(/^pub enum SeekFrom \{\n([^}]+)\}/m)?.[1]
    .trim()
    .split(/\n\s*/);
  if (fields?.join(' ') !== 'Start(u64), End(i64), Current(i64),') {
    throw new Error('Review std SeekFrom');
  }
  const std = join(specs, 'src/std');
  writeFileSync(`${std}.antt`, 'pub mod specs\npub mod types\n');
  writeFileSync(
    join(std, 'types.antt'),
    [
      'from Prim.Native.Nat use \u2115',
      'from RattleIntegers.Integer use \u2124',
      'pub data io-seek-SeekFrom : Type 0 where',
      ...fields.map(
        (field) =>
          '  ' +
          field.split('(')[0] +
          ' : ' +
          (field.includes('u64') ? '\u2115' : '\u2124') +
          ' \u2192 io-seek-SeekFrom',
      ),
      '',
    ].join('\n'),
  );
  // The spec tree has dependencies beyond those of the answer projects.
  const logic = join(directory, 'rattle/logic');
  for (const path of ['checker', 'floats', 'linux/descriptors', 'reordering']) {
    const directory = join(logic, path);
    const config = readJson<{ name: string; mounts: Record<string, string> }>(
      join(directory, 'antt-project.json'),
    );
    project.mounts[config.name] = directory;
    for (const [name, relative] of Object.entries(config.mounts)) {
      project.mounts[name] = join(directory, relative);
    }
  }
  writeFileSync(join(specs, 'antt-project.json'), JSON.stringify(project));
  return project;
}

// Crate specs refer to each other through Rattle.<crate>.specs. Preserve
// those qualified names, even for references within the same crate.
export function mountSpecs(
  directory: string,
  crates = ['core', 'alloc', 'std'],
  directoryRoot = CHECKOUT,
) {
  const logic = join(directoryRoot, 'rattle/logic');
  const generated = join(logic, 'generated');
  const config = readJson<{ mounts: Record<string, string> }>(join(generated, 'antt-project.json'));
  const mounts = Object.fromEntries(
    Object.entries(config.mounts).map(([key, path]) => [key, resolve(generated, path)]),
  );
  mounts.RattleGenerated = generated;
  mounts.RattleTypes = join(logic, 'types');
  const project = { name: 'Rattle', mounts, 'native-extensions': ['nat', 'char', 'string'] };
  mkdirSync(join(directory, 'src'), { recursive: true });
  writeFileSync(join(directory, 'antt-project.json'), JSON.stringify(project));
  writeFileSync(join(directory, 'src/Lib.antt'), crates.map((c) => `pub mod ${c}\n`).join(''));
  for (const crate of crates) {
    const target = join(directory, 'src', crate);
    writeFileSync(`${target}.antt`, 'pub mod specs\n');
    cpSync(join(directoryRoot, 'rattle/library', crate, 'specs'), join(target, 'specs'), {
      recursive: true,
      dereference: true,
    });
  }
  return project;
}
