import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import test from 'node:test';
import { ROOT } from '../../cli/paths.mts';

/** A folder imports only from the rows above its own. Folders in one row do not know each other. */
const LAYERS = {
  cli: [['catalog', 'setup'], ['query', 'show'], ['search'], ['mcp'], ['commands']],
  scripts: [['shared'], ['harvest'], ['index'], ['library'], ['checks'], ['release', 'docs']],
};

test('no folder imports from its own layer or from a later one', () => {
  const files = globSync('{cli,scripts}/*/**/*.mts', { cwd: ROOT });
  const modules = files.filter((file) => !file.endsWith('.test.mts'));
  assert.ok(modules.length > 0);

  const refused = modules.flatMap((file) =>
    refusedImports(file, readFileSync(join(ROOT, file), 'utf8')),
  );
  assert.deepEqual(refused, []);
});

test('an import against the direction is refused, whether static, on demand or of a type', () => {
  for (const [file, text] of [
    ['cli/catalog/card.mts', "import { rank } from '../search/rank.mts';"],
    ['cli/show/show.mts', "import type { Query } from '../query/query.mts';"],
    ['scripts/harvest/numbers.mts', "import {\n  areaOf,\n} from '../index/index-ecosystem.mts';"],
    ['scripts/checks/eval.mts', "await import('../release/public.mts');"],
    ['scripts/new/first.mts', "import { writeJson } from '../shared/json.mts';"],
  ]) {
    assert.equal(refusedImports(file, text).length, 1, file);
  }

  const allowed = "import { isFamily } from '../../cli/catalog/card.mts';\nimport './rank.mts';";
  assert.deepEqual(refusedImports('scripts/shared/json.mts', allowed), []);
});

test('the search that a browser runs loads no Node module', () => {
  assert.deepEqual(nodeImports('cli/search/reply.mts'), []);
  assert.deepEqual(nodeImports('cli/query/plan.mts'), []);

  // Hashing needs Node, so the walk must find it where it is.
  assert.ok(
    nodeImports('cli/search/search.mts').includes('cli/catalog/fingerprint.mts node:crypto'),
  );
});

function refusedImports(file: string, text: string): string[] {
  const [root, folder] = file.split('/');
  const layers = LAYERS[root as keyof typeof LAYERS];
  const layerOf = (name: string) => layers.findIndex((folders) => folders.includes(name));

  const imported = [...text.matchAll(/(?:from |import\(\s*|import )'\.\.\/([\w-]+)\//g)];
  return imported
    .filter(([, target]) => layerOf(folder) <= layerOf(target) || layerOf(target) < 0)
    .map(([, target]) => `${file} imports from ${target}/`);
}

/** The Node modules that load together with a file, each after the file that imports it. */
function nodeImports(entry: string): string[] {
  const found: string[] = [];
  const reached = new Set([entry]);
  for (const file of reached) {
    for (const target of loadedModules(readFileSync(join(ROOT, file), 'utf8'))) {
      if (target.startsWith('node:')) {
        found.push(`${file} ${target}`);
      }
      if (target.startsWith('.')) {
        reached.add(posix.join(posix.dirname(file), target));
      }
    }
  }

  return found;
}

/** What the static imports and re-exports of a file load. Imports of types load nothing. */
function loadedModules(text: string): string[] {
  const statements = text.matchAll(
    /^(?:import|export) (?!type )(?:[\w*{][^;'"()]*? from )?'([^']+)';/gm,
  );
  return Array.from(statements, ([, target]) => target);
}
