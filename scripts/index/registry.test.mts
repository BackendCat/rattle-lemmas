import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { isFamily, isUpstream, Kind, Licence, RATTLE_REPOSITORY } from '../../cli/catalog/card.mts';
import { readAllCards } from '../../cli/catalog/read-index.mts';
import { ROOT, readJson, UPSTREAM } from '../../cli/paths.mts';
import { createPlanner } from '../../cli/query/plan.mts';
import { QueryMode } from '../../cli/query/query.mts';
import { createQuery } from '../../cli/search/search.mts';
import { isPermissive } from '../harvest/licence.mts';
import { requireAccepted } from '../shared/antt.mts';
import { readHeads, stripComments } from '../shared/declarations.mts';
import { author, registryCard, verifyCard } from './registry.mts';

const cards = readAllCards();
const registry = cards.filter((card) => 'family' in card);

test('private Rattle helpers cite the pinned declaration and its exact signature', () => {
  const helpers = {
    Elem: ['same_elements', 'at_set_other'],
    List: ['two_more', 'three_more'],
  };
  for (const [area, names] of Object.entries(helpers)) {
    const text = readFileSync(join(ROOT, 'src', `${area}.antt`), 'utf8');
    const lines = text.split('\n');
    const heads = readHeads(stripComments(text));
    for (const name of names) {
      const local = heads.find((head) => head.name === name && !head.exported);
      assert.ok(local, name);

      const source = author(lines[local.line - 2]?.trim());
      assert.ok(source, `Missing attribution for ${name}`);
      assert.equal(source.repo, RATTLE_REPOSITORY);
      assert.equal(source.commit, UPSTREAM);
      assert.equal(source.licence, Licence.APACHE);

      const original = cards.find(
        (card) =>
          isUpstream(card) &&
          card.rattle === UPSTREAM &&
          card.path === source.path &&
          card.line === source.line,
      );
      assert.equal(original?.name, name);
      assert.equal(original.statement, local.statement, name);
    }
  }
});

test('a lemma needs the credit of a permissively licensed proof', () => {
  const text = readFileSync(join(ROOT, 'src/Lookup.antt'), 'utf8');
  const code = stripComments(text).split('\n');
  const head = readHeads(code.join('\n')).find(({ name }) => name === 'take-le')!;
  const families = cards.filter(isFamily);
  const evidence = { copiedDeclarations: [], promotedFamilies: [], families };

  const cardWith = (credit: string) => {
    const lines = text.split('\n').with(head.line - 2, credit);
    return registryCard(
      { area: 'Lookup', module: 'rattle_lemmas.Lookup', lines, code },
      head,
      evidence,
    );
  };

  const credit = text.split('\n')[head.line - 2];
  assert.deepEqual(cardWith(credit).sources[0], author(credit));
  const refusal = /No permissively licensed source for rattle_lemmas\.Lookup\.take-le/;
  for (const wrong of ['', '-- Typed by hand.', credit.replace('MIT', 'LGPL-2.1')]) {
    assert.throws(() => cardWith(wrong), refusal);
  }
});

test('every library lemma credits a permissively licensed proof first', () => {
  const refused = registry.filter((card) => !isPermissive(card.sources[0].licence));
  assert.deepEqual(refused, []);
});

test('each proof has one public card', () => {
  const promoted = cards.filter((card) => card.id.startsWith('harvest.'));
  const adapted = cards.filter((card) => card.id.startsWith('adapted.'));
  assert.equal(registry.length, 23 + promoted.length + adapted.length);
  assert.equal(new Set(registry.map((card) => card.family)).size, registry.length);

  const query = createQuery(cards);
  for (const card of registry) {
    assert.equal(card.checked, true);
    assert.equal(
      query({ mode: QueryMode.NAME, name: `${card.module}.${card.name}` })[0].id,
      card.id,
    );
    const family = cards.find((other) => other.id === card.family);
    assert.ok(family && 'library' in family && family.library === card.id);
  }
});

test('all adaptation phrases select their import, and explicit modes still win', () => {
  const plan = createPlanner(cards);
  const query = createQuery(cards);
  const adapted = registry.filter((card) => card.family.startsWith('adapted.'));
  assert.ok(adapted.length > 0);
  const guide = readFileSync(join(ROOT, 'docs/PHRASES.md'), 'utf8');
  for (const card of adapted) {
    assert.ok(card.phrases?.length, card.id);
    assert.ok(guide.includes(`| \`${card.name}\` | ${card.phrases.join(' | ')} |`), card.id);
    for (const phrase of card.phrases) {
      assert.equal(query(plan(phrase.toUpperCase().replaceAll(' ', '   ')))[0].id, card.id);
      assert.equal(plan(phrase, QueryMode.USES).mode, QueryMode.USES);
    }
  }
  const [first, second] = adapted;
  const phrases = first.phrases;
  const source = cards.find(isUpstream);
  assert.ok(source);
  const foreign = { ...source, phrases };
  assert.doesNotThrow(() => createPlanner([first, foreign]));
  assert.throws(() => createPlanner([{ ...first, phrases: [' '] }]), /Invalid/);
  assert.throws(() => createPlanner([first, { ...second, phrases }]), /duplicate search phrase/);
});

test('copies preserve the statement and fingerprint of the private declaration', () => {
  const copies = registry.filter((card) => card.copiedFrom);
  assert.equal(copies.length, 13);
  for (const copy of copies) {
    const original = cards.find((card) => card.id === copy.copiedFrom);
    assert.equal(original?.kind, Kind.RATTLE_PRIVATE);
    assert.equal(original.fingerprint, copy.fingerprint);
    assert.equal(original.statement, copy.statement);
  }
});

test('the index rejects stale and unchecked cards', () => {
  const [card] = registry;
  verifyCard(card, card);
  assert.throws(() => verifyCard({ ...card, statement: 'different' }, card), /Stale/);
  assert.throws(() => verifyCard({ ...card, checked: false }, card), /not accepted/);
});

test('the report gate checks assumptions, holes and kernel checks in dependencies too', () => {
  const counts = { axioms: 0, with_holes: 0, admitted_by_signature: 0 };
  const dependency = {
    name: 'dependency',
    verdict: 'accepted',
    kernel_checked: true,
    counts,
    leads_to: [],
    declaration_reports: [],
  };
  const report = {
    verdict: 'accepted',
    exit_status: 0,
    sums: { not_admitted: 0, files_that_are_no_modules: 0, libraries_unchecked: 0 },
    trust: { assumed: [], on_trust_by_module: [] },
    modules: [dependency],
    declared: { dependency: ['fact'] },
  };

  assert.deepEqual(requireAccepted(report), report.declared);
  assert.throws(() => requireAccepted({ ...report, verdict: 'refused' }));
  assert.throws(() =>
    requireAccepted({ ...report, trust: { ...report.trust, assumed: ['axiom'] } }),
  );
  assert.throws(() =>
    requireAccepted({ ...report, modules: [{ ...dependency, kernel_checked: false }] }),
  );
  for (const key of Object.keys(counts)) {
    const bad = { ...dependency, counts: { ...counts, [key]: 1 } };
    assert.throws(() => requireAccepted({ ...report, modules: [bad] }), /dependency/);
  }
});

test('every Apache author and copied upstream proof has its pinned repository NOTICE', () => {
  const reviewed = readJson<Record<string, string[] | null>>(
    join(ROOT, 'data/review/apache-notices.json'),
  );
  const notice = readFileSync(join(ROOT, 'NOTICE'), 'utf8');

  const missing: string[] = [];
  for (const pin of apachePins()) {
    assert.ok(Object.hasOwn(reviewed, pin), `Unreviewed Apache source ${pin}`);
    const texts = reviewed[pin];
    // A reviewed repository may have no root NOTICE.
    if (texts === null) continue;
    assert.ok(texts.length > 0 && texts.every((text) => text.trim()), `Empty notice for ${pin}`);
    if (!texts.every((text) => notice.includes(text))) {
      missing.push(pin);
    }
  }
  assert.deepEqual(missing, [], `Missing source NOTICE for ${missing.join(', ')}`);
});

/** The repositories and commits of the Apache proofs that ship. */
function apachePins(): Set<string> {
  const pins = new Set<string>();
  const directory = join(ROOT, 'src');
  for (const file of readdirSync(directory, { recursive: true, encoding: 'utf8' })) {
    if (!file.endsWith('.antt')) continue;
    for (const line of readFileSync(join(directory, file), 'utf8').split('\n')) {
      if (!/^\s*--\s*Author:/.test(line)) continue;
      const source = author(line.trim());
      assert.ok(source, `${file}: invalid author line ${line}`);
      if (source.licence === Licence.APACHE) {
        pins.add(`${source.repo}@${source.commit}`);
      }
    }
  }

  // Some upstream copies are attributed in file headers and registry cards.
  for (const card of registry) {
    const [source] = card.sources;
    if (source.licence === Licence.APACHE) {
      pins.add(`${source.repo}@${source.commit}`);
    }
  }

  return pins;
}
