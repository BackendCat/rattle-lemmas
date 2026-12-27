import assert from 'node:assert/strict';
import test from 'node:test';
import { readIndex } from '../catalog/read-index.mts';
import { QueryMode } from '../query/query.mts';
import { createSearch, installedPlanner } from './search.mts';

const cards = readIndex();
const plan = installedPlanner(cards);
const search = createSearch(cards);

test('a goal without spaces finds what the spaced goal finds', () => {
  for (const [compact, spaced, id] of [
    ['n+0=n', 'n + 0 = n', 'native.Nat.add-zero'],
    ['m*ℤone=m', 'm *ℤ one = m', 'std.Int.*ℤ-one'],
    ['0 < 2^k', '0 < 2 ^ k', 'native.Bits.two-pow-pos'],
    ['lo<=ᶠr', 'lo <=ᶠ r', 'Rattle.core.specs.Lemmas.Numbers.Elementary.OfResults.at_least'],
    ['u<=±abs u', 'u <=± abs u', 'reals.Field.Size.≤±-abs'],
    ['n<=n*n', 'n <= n * n', 'Rattle.core.specs.Lemmas.Numbers.Integers.Signed.within_square'],
    ['n≤Nat.suc n', 'n ≤ Nat.suc n', 'native.Nat.le-suc'],
    ['a<b->b<c->a<c', 'a < b -> b < c -> a < c', 'native.Nat.lt_trans'],
  ]) {
    const { message, results } = search(plan(compact));

    assert.equal(message, `Read with spaces added: ${spaced}`);
    assert.ok(
      results.some((result) => result.id === id),
      compact,
    );
    assert.deepEqual(results, search(plan(spaced)).results);
  }
});

test('a goal with results as written is not read again', () => {
  assert.equal(search(plan('n + 0 = n')).message, undefined);
  assert.equal(search(plan('n<=Nat.suc n')).message, undefined);
});

test('names stay whole next to an operator', () => {
  for (const [compact, spaced] of [
    ['Nat-x+0=Nat-x', 'Nat-x + 0 = Nat-x'],
    ["n'+0=n'", "n' + 0 = n'"],
    ['x_1+0=x_1', 'x_1 + 0 = x_1'],
    ['le-x*0=0', 'le-x * 0 = 0'],
  ]) {
    const { message } = search(plan(compact, QueryMode.GOAL));
    assert.equal(message, `Read with spaces added: ${spaced}`);
  }
});

test('a goal that spaces do not help keeps the advice for a miss', () => {
  const { results, message } = search(plan('foo_bar+baz=quux*zork->bot'));

  assert.deepEqual(results, []);
  assert.match(message!, /^Nothing in the index matches this goal/);
});

test('a definition with an alias of its module is searched by its own name', () => {
  const { results, message } = search(plan('M.*ℤ'));

  assert.equal(message, 'Searched for "*ℤ" in place of "M.*ℤ", whose module is not in the index.');
  assert.deepEqual(results, search(plan('*ℤ', QueryMode.USES)).results);

  const partial = search(plan('M.*ℤ nosuch', QueryMode.USES));
  assert.match(partial.message!, /in place of "M\.\*ℤ".* contains "nosuch"\.$/);
});

test('a definition with a full module path stays a miss', () => {
  for (const name of ['std.List.*ℤ', 'unknown.Option.get']) {
    const { results, message } = search(plan(name, QueryMode.USES));

    assert.deepEqual(results, []);
    assert.ok(message!.startsWith(`No statement uses "${name}"`));
  }
});

test('a failed retry shows the inserted spaces', () => {
  const { results, message } = search(plan('fruit+red=blue*green->bot'));
  assert.deepEqual(results, []);
  assert.ok(message);
  assert.ok(message.includes('fruit + red = blue * green -> bot'));
  assert.doesNotMatch(message, /Put spaces around operators/);
});
