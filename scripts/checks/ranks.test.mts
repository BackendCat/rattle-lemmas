import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { lostSince, measure, measureShared, recordMisses } from './ranks.mts';

const SIX = ['a', 'b', 'c', 'd', 'e', 'f'];

type Case = [
  name: string,
  sharers: string[],
  answers: string[],
  isFirst: boolean,
  isInFive: boolean,
];

const CASES: Case[] = [
  ['the lemma itself comes first', ['a', 'b'], ['a', 'x'], true, true],
  ['a lemma with the same query comes first', ['a', 'b'], ['b', 'a'], true, true],
  ['another lemma comes first', ['a', 'b'], ['x', 'a'], false, true],
  ['the lemma is crowded out by others', ['a', 'b'], ['b', 'x', 'y', 'z', 'w'], true, false],
  ['the same query fills all five', SIX, ['b', 'c', 'd', 'e', 'f'], true, true],
  ['another lemma takes one of the five', SIX, ['b', 'c', 'd', 'e', 'x'], true, false],
  ['nothing is found', ['a'], [], false, false],
];

describe('a query that several lemmas share', () => {
  for (const [name, sharers, answers, isFirst, isInFive] of CASES) {
    it(`counts correctly when ${name}`, () => {
      const measured = measureShared('Conclusion', [
        { id: 'a', sharers: new Set(sharers), answers },
      ]);

      assert.deepEqual(measured.outcomes, [{ id: 'a', isFirst, isInFive }]);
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

describe('the record of misses', () => {
  const recorded = recordMisses([
    measure('Conclusion', [
      { id: 'found', rank: 1 },
      { id: 'removed', rank: 1 },
      { id: 'missed', rank: 0 },
      { id: 'second', rank: 2 },
    ]),
  ]);

  it('lists every measured query by id with its misses', () => {
    assert.deepEqual(recorded, [
      { id: 'found', misses: [] },
      { id: 'missed', misses: ['Conclusion, first', 'Conclusion, top five'] },
      { id: 'removed', misses: [] },
      { id: 'second', misses: ['Conclusion, first'] },
    ]);
  });

  it('lets a new query fail, an old miss stay and a lemma leave the index', () => {
    const current = recordMisses([
      measure('Conclusion', [
        { id: 'found', rank: 1 },
        { id: 'missed', rank: 0 },
        { id: 'new', rank: 0 },
        { id: 'second', rank: 5 },
      ]),
    ]);

    assert.deepEqual(lostSince(recorded, current), []);
  });

  it('names what was found before and is lost now', () => {
    const current = recordMisses([
      measure('Conclusion', [
        { id: 'found', rank: 2 },
        { id: 'second', rank: 0 },
      ]),
    ]);

    assert.deepEqual(lostSince(recorded, current), [
      { id: 'found', misses: ['Conclusion, first'] },
      { id: 'second', misses: ['Conclusion, top five'] },
    ]);
  });
});
