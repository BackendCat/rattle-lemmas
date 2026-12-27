/**
 * `rattle-lemmas setup`: connects this library to a Rattle checkout, so that its modules can be
 * imported, and prints the mounts for the project that imports them.
 * @module
 */

import { hash } from 'node:crypto';
import {
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { join, relative } from 'node:path';
import {
  CHECKOUT,
  checkoutError,
  installedLibrary,
  ROOT,
  UPSTREAM,
  verifyCheckout,
} from '../paths.mts';
import { extractCore, VENDOR_DIRECTORY, verifyVendor } from './core.mts';
import {
  GENERATED_EXTENSIONS,
  GENERATED_PATH,
  NAT_EXTENSIONS,
  NATIVE_PATH,
  PROJECT_FILE,
  STD_PATH,
} from './project.mts';
import { prepareSpecs } from './specs.mts';

const CACHE = join(ROOT, '.cache');

/** The parts of the core specs that generated projects replace with their own. */
const VENDOR_LINE = /^(?:pub mod Vendor|use rattle_lemmas\.Vendor\.Rattle(?:Generated)?)\n/gm;

/**
 * Prepares the library and prints what to add to `antt-project.json`.
 *
 * @param path - A Rattle checkout.
 * @param generated - The core specs of a project whose AnTT files Rattle generated.
 * @returns What is wrong with the arguments, if anything.
 */
export function setup(path: string, generated?: string): string | undefined {
  const problem = checkoutError(path);
  if (problem) {
    return problem;
  }
  if (generated && !isProject(generated)) {
    return `${generated} is not a core specs project.`;
  }

  const checkout = realpathSync(path);
  linkCheckout(checkout);
  prepareSpecs(join(CACHE, 'specs'), checkout);
  const directory = generated
    ? prepareGenerated(realpathSync(generated), CACHE, checkout)
    : undefined;

  console.log(`Rattle ${UPSTREAM}. Merge into antt-project.json`);
  console.log(JSON.stringify(projectSettings(path, generated, directory), null, 2));
  return undefined;
}

/** Prepares this checkout of the library for its own checks. */
export function setupLibrary() {
  verifyCheckout();
  linkCheckout(realpathSync(CHECKOUT));
}

/** The project files of the library refer to Rattle as `.cache/upstream`. */
function linkCheckout(checkout: string) {
  verifyVendor(VENDOR_DIRECTORY, extractCore(checkout));

  mkdirSync(CACHE, { recursive: true });
  const link = join(CACHE, 'upstream');
  // A rename replaces an existing link in one step.
  const temporary = `${link}.${process.pid}`;
  symlinkSync(checkout, temporary, 'dir');
  renameSync(temporary, link);
}

/** The settings with paths relative to the current directory, where the user runs `setup`. */
function projectSettings(checkout: string, generated?: string, directory?: string) {
  const fromHere = (path: string) => relative(process.cwd(), path) || '.';
  const library = installedLibrary();
  const mounts = {
    rattle_lemmas: directory ? `${library}/.cache/${directory}` : library,
    std: fromHere(join(checkout, STD_PATH)),
    native: fromHere(join(checkout, NATIVE_PATH)),
  };
  if (!generated) return { mounts, 'native-extensions': NAT_EXTENSIONS };

  const generatedMounts = {
    'Rattle.core.specs': fromHere(generated),
    RattleGenerated: fromHere(join(checkout, GENERATED_PATH)),
  };
  return { mounts: { ...mounts, ...generatedMounts }, 'native-extensions': GENERATED_EXTENSIONS };
}

/**
 * Writes a second copy of the library for generated projects. Their lemmas have to use the very
 * same `Ordering` type as the core specs of the project, not the one vendored here.
 */
export function prepareGenerated(coreSpecs: string, cache: string, checkout: string): string {
  // Projects sharing a package can have different checkouts behind .cache/upstream.
  const name = `generated-${hash('sha256', JSON.stringify([coreSpecs, checkout]))}`;
  const directory = join(cache, name);
  const target = join(directory, 'src');
  mkdirSync(target, { recursive: true });

  const source = join(ROOT, 'src');
  for (const file of readdirSync(source).filter((name) => name.endsWith('.antt'))) {
    const text = readFileSync(join(source, file), 'utf8');
    writeFileSync(join(target, file), text.replace(VENDOR_LINE, ''));
  }

  const project = {
    name: 'rattle_lemmas',
    mounts: {
      std: join(checkout, STD_PATH),
      native: join(checkout, NATIVE_PATH),
      'Rattle.core.specs': coreSpecs,
      RattleGenerated: join(checkout, GENERATED_PATH),
    },
    'native-extensions': GENERATED_EXTENSIONS,
  };
  writeFileSync(join(directory, PROJECT_FILE), JSON.stringify(project));
  return name;
}

/** The generated project must be readable before setup changes any mounts. */
export function isProject(directory: string): boolean {
  try {
    const project: unknown = JSON.parse(readFileSync(join(directory, PROJECT_FILE), 'utf8'));
    return project !== null && typeof project === 'object' && !Array.isArray(project);
  } catch {
    return false;
  }
}
