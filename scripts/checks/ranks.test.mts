import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { measureShared } from './ranks.mts';

const SIX = ['a', 'b', 'c', 'd', 'e', 'f'];

type Case = [name: string, sharers: string[], answers: string[], first: number, five: number];

const CASES: Case[] = [
  ['the lemma itself comes first', ['a', 'b'], ['a', 'x'], 1, 1],
  ['a lemma with the same query comes first', ['a', 'b'], ['b', 'a'], 1, 1],
  ['another lemma comes first', ['a', 'b'], ['x', 'a'], 0, 1],
  ['the lemma is crowded out by others', ['a', 'b'], ['b', 'x', 'y', 'z', 'w'], 1, 0],
  ['the same query fills all five', SIX, ['b', 'c', 'd', 'e', 'f'], 1, 1],
  ['another lemma takes one of the five', SIX, ['b', 'c', 'd', 'e', 'x'], 1, 0],
  ['nothing is found', ['a'], [], 0, 0],
];

describe('a query that several lemmas share', () => {
  for (const [name, sharers, answers, first, five] of CASES) {
    it(`counts correctly when ${name}`, () => {
      const measured = measureShared('Conclusion', [
        { id: 'a', sharers: new Set(sharers), answers },
      ]);

      assert.deepEqual([measured.first, measured.five], [first, five]);
    });
  }

  it('counts the lemmas that share a query', () => {
    const shared = new Set(['a', 'b']);
    const measured = measureShared('Conclusion', [
      { id: 'a', sharers: shared, answers: ['a'] },
      { id: 'b', sharers: shared, answers: ['a'] },
      { id: 'c', sharers: new Set(['c']), answers: ['c'] },
    ]);

    assert.equal(measured.sharing, 2);
  });
});
