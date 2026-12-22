import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { isUpstream } from '../../cli/catalog/card.mts';
import { readAllCards } from '../../cli/catalog/read-index.mts';
import { ROOT, readJson, UPSTREAM } from '../../cli/paths.mts';
import { createQuery } from '../../cli/search/search.mts';
import { requireAccepted } from '../checks/antt.mts';
import { harvest, stripComments } from '../index/declarations.mts';
import { author, verifyCard } from './registry.mts';

const cards = readAllCards();
const registry = cards.filter((c) => 'family' in c);

test('private Rattle helpers cite the pinned declaration and its exact signature', () => {
  const helpers = {
    Elem: ['same_elements', 'at_set_other'],
    List: ['two_more', 'three_more'],
  };
  for (const [area, names] of Object.entries(helpers)) {
    const text = readFileSync(join(ROOT, 'src', `${area}.antt`), 'utf8');
    const lines = text.split('\n');
    const heads = harvest(stripComments(text));
    for (const name of names) {
      const local = heads.find((h) => h.name === name && !h.exported);
      assert.ok(local, name);
      const source = author(lines[local.line - 2]?.trim());
      assert.ok(source, `Missing attribution for ${name}`);
      assert.equal(source.repo, 'anthropics/rattle');
      assert.equal(source.commit, UPSTREAM);
      assert.equal(source.licence, 'Apache-2.0');
      const original = cards.find(
        (c) =>
          isUpstream(c) &&
          c.rattle === UPSTREAM &&
          c.path === source.path &&
          c.line === source.line,
      );
      assert.equal(original?.name, name);
      assert.equal(original.statement, local.statement, name);
    }
  }
});

test('each proof has one public card and copies preserve the upstream fingerprint', () => {
  assert.equal(registry.length, 25 + cards.filter((c) => c.id.startsWith('harvest.')).length);
  assert.equal(new Set(registry.map((c) => c.family)).size, registry.length);
  assert.equal(registry.filter((c) => c.copiedFrom).length, 13);
  const query = createQuery(cards);
  for (const card of registry) {
    assert.equal(card.checked, true);
    assert.equal(query({ name: `${card.module}.${card.name}` })[0].id, card.id);
    const family = cards.find((c) => c.id === card.family);
    assert.ok(family && 'library' in family && family.library === card.id);
    if (!card.copiedFrom) continue;
    const target = cards.find((c) => c.id === card.copiedFrom);
    assert.equal(target?.kind, 'rattle-private');
    assert.equal(target.fingerprint, card.fingerprint);
    assert.equal(target.statement, card.statement);
  }
});

test('the index rejects stale, unchecked and refused cards', () => {
  const card = registry[0];
  verifyCard(card, card);
  assert.throws(() => verifyCard({ ...card, statement: 'different' }, card), /Stale/);
  assert.throws(() => verifyCard({ ...card, checked: false }, card), /not accepted/);
  const refused = { ...card, checked: false };
  assert.throws(() => verifyCard(refused, card), /not accepted/);
});

test('the report gate checks assumptions, holes and kernel checks in dependencies too', () => {
  const counts = { axioms: 0, with_holes: 0, admitted_by_signature: 0 };
  const module = {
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
    modules: [module],
    declared: { dependency: ['fact'] },
  };
  assert.deepEqual(requireAccepted(report), report.declared);
  assert.throws(() => requireAccepted({ ...report, verdict: 'refused' }));
  assert.throws(() =>
    requireAccepted({ ...report, trust: { ...report.trust, assumed: ['axiom'] } }),
  );
  assert.throws(() =>
    requireAccepted({ ...report, modules: [{ ...module, kernel_checked: false }] }),
  );
  for (const key of Object.keys(counts)) {
    const bad = { ...module, counts: { ...counts, [key]: 1 } };
    assert.throws(() => requireAccepted({ ...report, modules: [bad] }), /dependency/);
  }
});

test('every Apache author and copied upstream proof has its pinned repository NOTICE', () => {
  const reviewed = readJson<Record<string, string[] | null>>(
    join(ROOT, 'data/apache-notices.json'),
  );
  const notice = readFileSync(join(ROOT, 'NOTICE'), 'utf8');
  const pins = new Set<string>();
  const directory = join(ROOT, 'src');
  for (const file of readdirSync(directory, { recursive: true, encoding: 'utf8' })) {
    if (!file.endsWith('.antt')) continue;
    for (const line of readFileSync(join(directory, file), 'utf8').split('\n')) {
      if (!/^\s*--\s*Author:/.test(line)) continue;
      const source = author(line.trim());
      assert.ok(source, `${file}: invalid author line ${line}`);
      if (source.licence === 'Apache-2.0') pins.add(`${source.repo}@${source.commit}`);
    }
  }
  // Some upstream copies are attributed in file headers and registry cards.
  for (const card of registry) {
    const source = card.sources[0];
    if (source.licence === 'Apache-2.0') pins.add(`${source.repo}@${source.commit}`);
  }
  const missing = [];
  for (const pin of pins) {
    assert.ok(Object.hasOwn(reviewed, pin), `Unreviewed Apache source ${pin}`);
    const texts = reviewed[pin];
    if (texts === null) continue; // Reviewed repository with no root NOTICE.
    assert.ok(texts.length > 0 && texts.every((t) => t.trim()), `Empty notice for ${pin}`);
    if (!texts.every((t) => notice.includes(t))) missing.push(pin);
  }
  assert.deepEqual(missing, [], `Missing source NOTICE for ${missing.join(', ')}`);
});
