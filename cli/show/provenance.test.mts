import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { Kind, RATTLE_REPOSITORY } from '../catalog/card.mts';
import { readIndex } from '../catalog/read-index.mts';
import { ROOT, readJson } from '../paths.mts';
import { createShow } from './show.mts';

test('replacement examples credit the private declaration and its witnesses', () => {
  const show = createShow(readIndex());
  assert.equal(show('tactic.eight')!.sources[0].repo, RATTLE_REPOSITORY);

  for (const id of Object.keys(readJson<object>(join(ROOT, 'data/review/replacements.json')))) {
    const original = show(id)!;
    const proof = show(original.instead!.id)!;
    const credit = proof.exampleSources.find((source) => source.copiedFrom === id);

    assert.deepEqual(credit?.sources, original.sources, id);
    assert.equal(proof.exampleSources.length, proof.examples.length);
    if (proof.kind === Kind.TACTIC) {
      assert.deepEqual(proof.sources, original.sources);
    }
  }
});
