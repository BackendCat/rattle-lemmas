import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

function filesUnder(root: string, directory: string): string[] {
  return readdirSync(join(root, directory), { recursive: true, withFileTypes: true })
    .filter((entry) => !entry.isDirectory())
    .map((entry) => {
      const file = relative(root, join(entry.parentPath, entry.name));
      assert.ok(entry.isFile(), `Expected a regular file at ${file}`);
      return file;
    })
    .sort();
}

/** Compare the complete file lists before checking every installed byte. */
export function checkSourceTree(root: string, installed: string, directory: string) {
  const files = filesUnder(root, directory);
  assert.deepEqual(filesUnder(installed, directory), files);
  for (const file of files) {
    assert.deepEqual(readFileSync(join(installed, file)), readFileSync(join(root, file)));
  }
}
