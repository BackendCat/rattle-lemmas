/**
 * Prepares the specs of Rattle's crates as one AnTT project. In Rattle they are spread over
 * the crates and get their module names from the build.
 * @module
 */

import { cpSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { CHECKOUT, readJson } from '../paths.mts';
import { GENERATED_EXTENSIONS, type Mounts, PROJECT_FILE, type Project } from './project.mts';

/** Projects that the specs import in addition to what the generated proofs mount. */
const LOGIC_PROJECTS = ['checker', 'floats', 'linux/descriptors', 'reordering'];

/** The only enum that the specs take from Rattle code, and its translation. */
const SEEK_FROM = 'Start(u64), End(i64), Current(i64),';
const SEEK_FROM_TYPES = `from Prim.Native.Nat use ℕ
from RattleIntegers.Integer use ℤ
pub data io-seek-SeekFrom : Type 0 where
  Start : ℕ → io-seek-SeekFrom
  End : ℤ → io-seek-SeekFrom
  Current : ℤ → io-seek-SeekFrom
`;

/** A project that others mount under its name. */
type NamedProject = Project & { name: string };

/** Writes a project with the specs of all crates to `specs`. */
export function prepareSpecs(specs: string, checkout: string): NamedProject {
  const library = join(checkout, 'rattle/library');
  const crates = readdirSync(library, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.name !== 'third_party' &&
        (entry.isDirectory() || entry.isSymbolicLink()) &&
        statSync(join(library, entry.name, 'specs'), { throwIfNoEntry: false })?.isDirectory(),
    )
    .map((entry) => entry.name);
  const project = mountSpecs(specs, crates, checkout);

  verifySeekFrom(checkout);
  writeFileSync(join(specs, 'src/std.antt'), 'pub mod specs\npub mod types\n');
  writeFileSync(join(specs, 'src/std/types.antt'), SEEK_FROM_TYPES);

  for (const path of LOGIC_PROJECTS) {
    const logic = join(checkout, 'rattle/logic', path);
    const { name, mounts } = readJson<NamedProject>(join(logic, PROJECT_FILE));
    project.mounts[name] = logic;
    Object.assign(project.mounts, resolveMounts(mounts, logic));
  }
  writeFileSync(join(specs, PROJECT_FILE), JSON.stringify(project));
  return project;
}

/**
 * `System.Io.Seeking` and `Buffers` use this enum. `rattle/reference/mounts/generate.sh`
 * translates it the same way.
 */
function verifySeekFrom(checkout: string) {
  const source = readFileSync(join(checkout, 'rattle/library/std/src/io/seek.rt'), 'utf8');
  const body = source.match(/^pub enum SeekFrom \{\n([^}]+)\}/m)?.[1] ?? '';
  const layout = body.trim().replace(/\n\s*/g, ' ');
  if (layout !== SEEK_FROM) throw new Error('Review std SeekFrom');
}

/**
 * Writes a project with the specs of the given crates. They refer to each other as
 * `Rattle.<crate>.specs`, even within one crate, so the project keeps those names.
 */
export function mountSpecs(
  specs: string,
  crates: readonly string[] = ['core', 'alloc', 'std'],
  checkout = CHECKOUT,
): NamedProject {
  const logic = join(checkout, 'rattle/logic');
  const generated = join(logic, 'generated');
  const { mounts } = readJson<NamedProject>(join(generated, PROJECT_FILE));
  const project: NamedProject = {
    name: 'Rattle',
    mounts: {
      ...resolveMounts(mounts, generated),
      RattleGenerated: generated,
      RattleTypes: join(logic, 'types'),
    },
    'native-extensions': GENERATED_EXTENSIONS,
  };

  const source = join(specs, 'src');
  mkdirSync(source, { recursive: true });
  writeFileSync(join(specs, PROJECT_FILE), JSON.stringify(project));
  writeFileSync(join(source, 'Lib.antt'), crates.map((crate) => `pub mod ${crate}\n`).join(''));
  for (const crate of crates) {
    writeFileSync(join(source, `${crate}.antt`), 'pub mod specs\n');
    cpSync(join(checkout, 'rattle/library', crate, 'specs'), join(source, crate, 'specs'), {
      recursive: true,
      dereference: true,
    });
  }

  return project;
}

/** The mounts of a project file are relative to the directory of that file. */
function resolveMounts(mounts: Mounts, directory: string): Mounts {
  const entries = Object.entries(mounts);
  return Object.fromEntries(entries.map(([name, path]) => [name, resolve(directory, path)]));
}
