import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { CHECKOUT, checkoutError, installedLibrary, ROOT, UPSTREAM } from '../paths.mts';
import { extractCore, VENDOR_DIRECTORY, verifyVendor } from './core.mts';
import { prepareSpecs } from './specs.mts';

export function setup(path = CHECKOUT, generated?: string, consumer = true) {
  const error = checkoutError(path);
  if (error) return error;
  if (generated && !existsSync(join(generated, 'antt-project.json'))) {
    return `${generated} is not a core specs project.`;
  }
  const directory = realpathSync(path);
  verifyVendor(VENDOR_DIRECTORY, extractCore(directory));
  const cache = join(ROOT, '.cache');
  mkdirSync(cache, { recursive: true });
  const link = join(cache, 'upstream');
  const temporary = `${link}.${process.pid}`;
  symlinkSync(directory, temporary, 'dir');
  renameSync(temporary, link);

  if (!consumer) return;
  prepareSpecs(join(cache, 'specs'), directory);
  if (generated) prepareGenerated(cache, realpathSync(generated));
  const fromHere = (path: string) => relative(process.cwd(), path) || '.';
  const mounts = {
    rattle_lemmas: installedLibrary() + (generated ? '/.cache/generated' : ''),
    std: fromHere(resolve(path, 'antt/lib')),
    native: fromHere(resolve(path, 'antt/lib/native')),
    ...(generated && {
      'Rattle.core.specs': fromHere(resolve(generated)),
      RattleGenerated: fromHere(resolve(path, 'rattle/logic/generated')),
    }),
  };
  console.log(`Rattle ${UPSTREAM}. Merge into antt-project.json`);
  console.log(
    JSON.stringify(
      { mounts, 'native-extensions': generated ? ['nat', 'char', 'string'] : ['nat'] },
      null,
      2,
    ),
  );
}

export function setupLibrary() {
  const error = setup(CHECKOUT, undefined, false);
  if (error) throw new Error(error);
}

// Generated projects need the very same Ordering type as their core specs.
// Prepare a second project using those mounts without changing tracked files.
function prepareGenerated(cache: string, core: string) {
  const directory = join(cache, 'generated');
  const src = join(directory, 'src');
  mkdirSync(src, { recursive: true });
  for (const file of readdirSync(join(ROOT, 'src')).filter((f) => f.endsWith('.antt'))) {
    const text = readFileSync(join(ROOT, 'src', file), 'utf8');
    writeFileSync(
      join(src, file),
      text.replace(/^(?:pub mod Vendor|use rattle_lemmas\.Vendor\.Rattle(?:Generated)?)\n/gm, ''),
    );
  }
  const mounts = {
    std: '../upstream/antt/lib',
    native: '../upstream/antt/lib/native',
    'Rattle.core.specs': core,
    RattleGenerated: '../upstream/rattle/logic/generated',
  };
  writeFileSync(
    join(directory, 'antt-project.json'),
    JSON.stringify({
      name: 'rattle_lemmas',
      mounts,
      'native-extensions': ['nat', 'char', 'string'],
    }),
  );
}
