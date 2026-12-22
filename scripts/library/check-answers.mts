import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { root } from '../../cli/paths.mts';
import { mountSpecs } from '../../cli/setup/specs.mts';
import { checkLibrary } from '../checks/antt.mts';
import { harvest } from '../index/declarations.mts';

// One file per goal. No other answer is in scope, even in a batch.
export function checkAnswers(modules: Map<string, string>, registry: boolean, library = root) {
  if (modules.size === 0) return;
  const directory = mkdtempSync(join(tmpdir(), 'lemma-answers-'));
  try {
    const specs = join(directory, 'specs');
    const project = mountSpecs(specs);
    const mounts = {
      ...project.mounts,
      Rattle: specs,
      ...(registry && { rattle_lemmas: library }),
    };
    const scratch = { ...project, name: 'Scratch', mounts };
    writeFileSync(join(directory, 'antt-project.json'), JSON.stringify(scratch));
    mkdirSync(join(directory, 'src'));
    const names = [...modules.keys()];
    writeFileSync(
      join(directory, 'src/Lib.antt'),
      names.map((name) => `pub mod ${name}\n`).join(''),
    );
    for (const [name, text] of modules) writeFileSync(join(directory, 'src', `${name}.antt`), text);
    const declared = checkLibrary(directory);
    for (const [name, text] of modules) {
      if (!declared[`Scratch.${name}`]?.includes(harvest(text)[0].name)) {
        throw new Error(`Missing checked goal ${name}`);
      }
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
