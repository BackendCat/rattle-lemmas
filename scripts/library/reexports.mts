/**
 * Keeps the old import of a renamed lemma working: its old module re-exports the new name.
 * @module
 */

import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { RENAMES, type Rename } from '../../cli/catalog/renames.mts';
import { checkImports } from '../shared/antt.mts';
import { stripComments } from '../shared/declarations.mts';

/** Re-exports each renamed lemma from its old module, so that old imports keep working. */
export function writeRenames(directory: string) {
  for (const rename of RENAMES) {
    const { file, line } = reexportOf(rename, directory);
    const text = readFileSync(file, 'utf8');
    if (hasLine(text, line)) continue;
    // A function, because a name can contain "$", which has a meaning in a replacement.
    const updated = text.replace(/^(?:--[^\n]*\n|\n)*/, (header) => `${header}${line}\n`);
    writeFileSync(file, updated);
  }
  checkRenames(directory);
}

export function checkRenames(directory: string) {
  for (const rename of RENAMES) {
    const { file, line, oldImport } = reexportOf(rename, directory);
    checkImports([oldImport], directory);
    assert.ok(hasLine(readFileSync(file, 'utf8'), line), `Wrong alias target, expected ${line}`);
  }
}

function reexportOf(rename: Rename, directory: string) {
  const qualifiedName = /^rattle_lemmas\.\w+\.[^.\s]+$/;
  assert.match(rename.old, qualifiedName);
  assert.match(rename.new, qualifiedName);
  assert.match(rename.version, /^0\.\d+\.\d+$/);

  const [, area, oldName] = rename.old.split('.');
  const [, target, name] = rename.new.split('.');
  assert.notEqual(area, target, 'AnTT cannot re-export from the same module');
  return {
    file: join(directory, 'src', `${area}.antt`),
    line: `pub from rattle_lemmas.${target} use ${name} as ${oldName}`,
    oldImport: `from rattle_lemmas.${area} use ${oldName}`,
  };
}

function hasLine(text: string, expected: string): boolean {
  const lines = stripComments(text).split('\n');
  return lines.some((line) => line.trim().replace(/\s+/g, ' ') === expected);
}
