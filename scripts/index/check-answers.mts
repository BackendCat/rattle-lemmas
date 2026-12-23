/**
 * Checks printed answers with AnTT, each in a file of its own.
 * @module
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mountSpecs } from '../../cli/setup/specs.mts';
import { checkLibrary } from '../shared/antt.mts';
import { readHeads } from '../shared/declarations.mts';

/**
 * One file per goal. No other answer is in scope, even in a batch.
 * Without a library, an answer that imports from this one is refused.
 */
export function checkAnswers(modules: Map<string, string>, library?: string) {
  if (modules.size === 0) return;

  const directory = mkdtempSync(join(tmpdir(), 'lemma-answers-'));
  try {
    const specs = join(directory, 'specs');
    const project = mountSpecs(specs);
    const mounts = {
      ...project.mounts,
      Rattle: specs,
      ...(library && { rattle_lemmas: library }),
    };
    const scratch = { ...project, name: 'Scratch', mounts };
    writeFileSync(join(directory, 'antt-project.json'), JSON.stringify(scratch));
    mkdirSync(join(directory, 'src'));

    const root = [...modules.keys()].map((name) => `pub mod ${name}\n`).join('');
    writeFileSync(join(directory, 'src/Lib.antt'), root);
    for (const [name, text] of modules) {
      writeFileSync(join(directory, 'src', `${name}.antt`), text);
    }

    const declared = checkLibrary(directory);
    for (const [name, text] of modules) {
      if (!declared[`Scratch.${name}`]?.includes(readHeads(text)[0].name)) {
        throw new Error(`Missing checked goal ${name}`);
      }
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
