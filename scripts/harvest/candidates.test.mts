import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { type Family, Kind, Licence } from '../../cli/catalog/card.mts';
import { signature } from '../../cli/catalog/fingerprint.mts';
import { readAllCards } from '../../cli/catalog/read-index.mts';
import { appendDeclaration, prepare, readWitness, select } from '../library/promotion.mts';
import {
  type Candidate,
  extract,
  FamilyStatus,
  group,
  parseFile,
  type Queued,
  SkipReason,
} from './candidates.mts';
import { classify, directoryLicences, fileLicence } from './licence.mts';
import { propose, readBaseline, type Witness } from './review.mts';

const apacheText = readFileSync(new URL('../../docs/Apache-2.0.txt', import.meta.url), 'utf8');
const mitText = readFileSync(new URL('../../LICENSE', import.meta.url), 'utf8');

function example(
  owner: string,
  licence: string | null,
  proof: string,
  { binder = 'n' } = {},
): Candidate {
  const lines = [
    'from Prim.Native.Nat use ℕ',
    'from std.Path use ◌≡◌',
    `pub fact : (${binder} : ℕ) → ${binder} ≡ ${binder}`,
    `fact ${binder} = ${proof}`,
  ];
  return extractFirst(owner, licence, lines);
}

function extractFirst(owner: string, licence: string | null, lines: string[]): Candidate {
  const parsed = parseFile(Buffer.from(lines.join('\n')));
  assert.ok(typeof parsed !== 'string');
  const commit = createHash('sha256').update(parsed.body).digest('hex');
  return extract(parsed, { repo: `${owner}/r`, commit, path: 'Test.antt', licence })[0];
}

/** The same proof seen in another place. */
function movedTo<Seen extends Witness>(seen: Seen, place: Partial<Seen['source']>): Seen {
  return { ...seen, source: { ...seen.source, ...place } };
}

function familyOf(...candidates: Candidate[]): Queued {
  const families = group(candidates, []);
  assert.equal(families.length, 1);
  return families[0];
}

test('distinct owners, definitions and proof texts matter, binder spelling does not', () => {
  const byRefl = example('a', Licence.MIT, 'refl');
  const byGrind = example('b', Licence.MIT, 'grind only', { binder: 'x' });

  assert.equal(byRefl.fingerprint, byGrind.fingerprint);
  assert.notEqual(byRefl.fingerprint, signature(byRefl.statement!).fingerprint);

  assert.deepEqual(group([byRefl, movedTo(byGrind, { repo: 'A/other' })], []), []);
  assert.deepEqual(group([byRefl, example('b', Licence.MIT, 'refl')], []), []);

  assert.deepEqual(group([byRefl, byGrind], []), group([byGrind, byRefl], []));
  assert.equal(familyOf(byRefl, byGrind).source.repo, 'a/r');
});

test('a family already in the index takes its status from the card', () => {
  const pair = [example('a', Licence.MIT, 'refl'), example('b', Licence.MIT, 'grind only')];
  const cards = readAllCards();

  for (const [kind, status] of [
    [Kind.RATTLE_LEMMAS, FamilyStatus.REGISTRY],
    [Kind.RATTLE, FamilyStatus.UPSTREAM],
    [Kind.RATTLE_PRIVATE, FamilyStatus.UPSTREAM],
  ]) {
    const card = cards.find((shown) => shown.kind === kind && !('proof' in shown))!;
    const copies = pair.map((candidate) => ({ ...candidate, fingerprint: card.fingerprint }));

    assert.equal(group(copies, [card])[0].status, status);
  }
});

test('a push or line shift adds no witness, while another proof, file or fork counts', () => {
  const byRefl = example('a', Licence.MIT, 'refl');
  const byGrind = example('b', Licence.MIT, 'grind');
  const scan = [movedTo(byRefl, { line: 55 }), byRefl, byGrind];

  const first = propose(
    { queue: [], savedWitnesses: [] },
    { repeated: group(scan, []), candidates: scan },
  );
  assert.deepEqual(first.rows[0].witnesses, [byGrind.source]);
  const observed = first.evidence.map((item) => item.source);
  assert.deepEqual(observed, [byRefl.source, byGrind.source]);

  const recorded = { queue: first.rows, savedWitnesses: [] };
  const pushed = movedTo(byRefl, { repo: 'A/r', commit: '1'.repeat(40), line: 20 });
  const second = propose(recorded, { repeated: [], candidates: [pushed] });
  assert.deepEqual(second.witnesses, []);
  assert.deepEqual(second.evidence, []);

  const changed = example('a', Licence.MIT, 'grind only');
  const fork = movedTo(byRefl, { repo: 'fork/r' });
  const file = movedTo(byRefl, { path: 'More.antt' });
  const extra = propose(recorded, { repeated: [], candidates: [changed, fork, file] });
  assert.equal(extra.witnesses.length, 3);

  const again = propose(
    { queue: first.rows, savedWitnesses: extra.witnesses },
    { repeated: [], candidates: [movedTo(changed, { commit: '2'.repeat(40) })] },
  );
  assert.deepEqual(again.witnesses, extra.witnesses);
  assert.deepEqual(again.evidence, []);
});

test('only permissive statements survive, even if the shortest proof is restricted', () => {
  const unlicensed = example('a', null, 'refl');
  const restricted = example('b', 'GPL-3.0', 'grind');
  const permissive = example('c', Licence.APACHE, 'grind only');

  assert.equal(unlicensed.statement, null);
  assert.equal(restricted.statement, null);
  assert.equal(familyOf(unlicensed, restricted).status, FamilyStatus.LINK_ONLY);
  assert.deepEqual(familyOf(unlicensed, restricted, permissive).source, permissive.source);
});

test('skip malformed input and balance delimiters outside comments and byte literals', () => {
  assert.equal(parseFile(Buffer.from([255])), SkipReason.INVALID_UTF8);
  assert.equal(parseFile(Buffer.from('f : (')), SkipReason.UNBALANCED);
  assert.equal(parseFile(Buffer.from('{- {- comment -}')), SkipReason.UNBALANCED);

  const body = "bytes = [ b']', b'\"', b'{' ]";
  const parsed = parseFile(Buffer.from(`${body} {- {- ( -} -} -- ]`));
  assert.ok(typeof parsed !== 'string');
  assert.equal(parsed.source.trim(), body);
});

test('discard empty proofs and holes next to punctuation', () => {
  for (const proof of ['', '-- later', '(?)', 'rw (?step, h)', 'refl\nfact (suc n) =']) {
    assert.equal(example('a', Licence.MIT, proof), undefined, proof);
  }
  for (const proof of ['\n  refl', 'get_elem? xs n', 'absurd h', 'f "?"']) {
    assert.ok(example('a', Licence.MIT, proof), proof);
  }
});

const factFile = [
  'from Prim.Native.Nat use ℕ',
  'from std.Path use ◌≡◌, refl',
  'fact : (n : ℕ) → n ≡ n',
  'fact n = refl',
  'unrelated : Bool',
  'unrelated = true',
].join('\n');

function factFamily(line = 3) {
  const byRefl = example('a', Licence.MIT, 'refl');
  const byGrind = example('b', Licence.MIT, 'grind only', { binder: 'x' });
  const row = familyOf(byRefl, byGrind);
  return { ...row, source: { ...row.source, line } };
}

test('promotion selects one permissive family by its prefix', () => {
  const row = factFamily();
  const linkOnly = { ...row, status: FamilyStatus.LINK_ONLY };

  assert.equal(select([row], row.fingerprint.slice(0, 8), [], []), row);
  assert.throws(() => select([row, row], row.fingerprint, [], []), /one family/);
  assert.throws(() => select([linkOnly], row.fingerprint, [], []), /permissive/);
});

test('a promoted proof carries its author and nothing unrelated', () => {
  const row = factFamily();

  const prepared = prepare(row, Buffer.from(factFile), Licence.MIT);
  const added = appendDeclaration('', prepared);

  assert.equal(prepared.snapshot.statement, row.statement);
  assert.match(added, /-- Author: a\/r .*Test.antt \(line 3, MIT\)\npub fact /);
  assert.doesNotMatch(added, /unrelated/);
});

test('promotion requires the selected witness, even when another witness used this proof', () => {
  const row = factFamily();
  const changed = Buffer.from(factFile.replace('= refl', '= grind only'));
  assert.throws(() => prepare(row, changed, Licence.MIT), /proof digest/);

  const spaced = Buffer.from(factFile.replace('= refl', '=   refl -- retained proof'));
  assert.match(prepare(row, spaced, Licence.MIT).declaration, /fact n = +refl/);
});

test('promotion copies a named earlier helper as a private one', () => {
  const helper = 'pub help : Type 0 ≡ Type 0\nhelp = refl\n';
  const input = Buffer.from(factFile.replace('fact :', `${helper}fact :`));
  const row = factFamily(5);

  const proof = appendDeclaration('', prepare(row, input, Licence.MIT, ['help']));

  assert.match(proof, /line 3, MIT\)\nhelp :/);
  assert.doesNotMatch(proof, /pub help/);
  assert.throws(() => prepare(row, input, Licence.MIT, ['missing']), /earlier helper/);
});

test('promotion imports core modules through one vendored alias', () => {
  const imported = 'from Rattle.core.specs.Numbers.Bits use count_ones';
  const alias = 'use rattle_lemmas.Vendor.Rattle\n';
  const input = factFile.replace(', refl', `, refl\n${imported}`).replace('= refl', '= count_ones');

  const reviewed = familyOf(
    extractFirst('a', Licence.MIT, input.split('\n')),
    example('b', Licence.MIT, 'grind only'),
  );
  const prepared = prepare(reviewed, Buffer.from(input), Licence.MIT);
  assert.ok(appendDeclaration('', prepared).includes(`${alias}from Prim.Native.Nat`));

  const reused = appendDeclaration(
    `-- Header\nfrom std.Path use refl\n${alias}pub earlier : Type 1\nearlier = Type 0\n`,
    prepared,
  );
  assert.equal(reused.split(alias).length, 2);
  assert.ok(reused.indexOf(imported) > reused.indexOf(alias));
});

test('promotion adds each missing import once, above the existing proofs', () => {
  const prepared = prepare(factFamily(), Buffer.from(factFile), Licence.MIT);

  const updated = appendDeclaration(
    '-- Header\nfrom Prim.Native.Nat use ℕ\n\npub earlier : Type 1\nearlier = Type 0\n',
    prepared,
  );

  assert.ok(updated.indexOf('from std.Path') < updated.indexOf('pub earlier'));
  assert.equal(updated.match(/from Prim.Native.Nat/g)?.length, 1);
  assert.equal(updated.match(/from std.Path/g)?.length, 1);
});

test('promotion refuses a missing licence, a changed statement and other definitions', () => {
  const row = factFamily();
  const input = Buffer.from(factFile);

  assert.throws(() => prepare(row, input, null), /licence/);
  assert.throws(() => prepare({ ...row, statement: 'different' }, input, Licence.MIT), /changed/);
  assert.throws(() => prepare({ ...row, fingerprint: '0' }, input, Licence.MIT), /fingerprint/);
});

interface TreeItem {
  mode: string;
  path: string;
  sha: string;
}

const pinned = {
  directory: 'b'.repeat(40),
  file: 'c'.repeat(40),
  licence: 'd'.repeat(40),
  notice: 'f'.repeat(40),
  nestedNotice: '1'.repeat(40),
};

/** A pinned commit with Apache-2.0 in spec and an unread licence at the top. */
function pinnedTrees() {
  const root: TreeItem[] = [
    { mode: '100644', path: 'LICENSE', sha: 'e'.repeat(40) },
    { mode: '040000', path: 'spec', sha: pinned.directory },
  ];
  const spec: TreeItem[] = [
    { mode: '100644', path: 'COPYING', sha: pinned.licence },
    { mode: '100644', path: 'Test.antt', sha: pinned.file },
  ];
  return { root, spec };
}

function withNotices({ root, spec }: ReturnType<typeof pinnedTrees>) {
  return {
    root: [...root, { mode: '100644', path: 'NOTICE', sha: pinned.notice }],
    spec: [...spec, { mode: '100644', path: 'NOTICE.md', sha: pinned.nestedNotice }],
  };
}

function readPinned(trees: ReturnType<typeof pinnedTrees>, licenceText = apacheText) {
  const family = familyOf(example('a', Licence.MIT, 'refl'), example('b', Licence.MIT, 'grind'));
  const row = { ...family, source: { ...family.source, path: 'spec/Test.antt' } };
  return readWitness(row, async (path) => {
    assert.ok(!path.includes('?recursive'));
    if (path.endsWith(pinned.licence)) {
      return new Response(licenceText);
    }
    if (path.endsWith(pinned.notice)) {
      return new Response('Example authors\n\nFork contributors');
    }
    if (path.endsWith(pinned.nestedNotice)) {
      return new Response('Nested notice');
    }
    if (path.endsWith(pinned.file)) {
      return new Response('source');
    }
    const tree = path.endsWith(pinned.directory) ? trees.spec : trees.root;
    return Response.json({ tree, truncated: false });
  });
}

test('promotion takes the nearest licence and every notice above an Apache file', async () => {
  const { input, fallback, attribution } = await readPinned(withNotices(pinnedTrees()));

  assert.equal(input.toString(), 'source');
  assert.equal(fallback, Licence.APACHE);
  assert.equal(attribution.file, 'NOTICE');
  assert.deepEqual(attribution.notices, ['Example authors\n\nFork contributors', 'Nested notice']);
  assert.ok(attribution.text.includes('Example authors\n\nFork contributors\n\nNested notice'));
});

test('promotion keeps the text of an MIT licence', async () => {
  const { attribution } = await readPinned(withNotices(pinnedTrees()), mitText);

  assert.equal(attribution.file, 'docs/MIT-notices.txt');
  assert.ok(attribution.text.includes(mitText.trim()));
  assert.deepEqual(attribution.notices, []);
});

test('promotion refuses a missing notice, a missing licence and a linked directory', async () => {
  const { root, spec } = withNotices(pinnedTrees());
  const unlicensed = { root: root.slice(1), spec: spec.slice(1) };
  const [directory, ...others] = unlicensed.root;
  const linked = { ...unlicensed, root: [{ ...directory, mode: '120000' }, ...others] };

  await assert.rejects(readPinned(pinnedTrees()), /NOTICE/);
  await assert.rejects(readPinned(unlicensed), /licence/);
  await assert.rejects(readPinned(linked), /directory/);
});

test('mixed files scope the licences and copied Apache credits ship in NOTICE', () => {
  const notice = readFileSync(new URL('../../NOTICE', import.meta.url), 'utf8');
  assert.match(notice, /Copyright 2026 Definitely Proved contributors/);
  assert.match(notice, /Copyright 2026 the coilmend authors/);
  for (const area of ['Bits', 'Nat', 'List', 'Endian']) {
    const header = readFileSync(new URL(`../../src/${area}.antt`, import.meta.url), 'utf8').split(
      'from Prim',
    )[0];
    assert.match(header, /MIT/);
    assert.match(header, /Apache-2.0/);
    assert.match(header, /Author/);
  }
});

test('restricted, incomplete and ambiguous grants stay link-only', () => {
  assert.equal(classify(apacheText.replace(/\s+/g, ' ')), Licence.APACHE);
  assert.equal(classify(mitText.replace('BackendCat', 'Example Team')), Licence.MIT);
  assert.equal(
    classify('MIT License Copyright X\nPermission is hereby granted\nSOFTWARE.\nExtra terms'),
    Licence.CUSTOM,
  );

  for (const text of [
    'Apache License Version 2.0, January 2004\nAdditional condition: non-commercial use only.',
    'MIT License Copyright A\nPermission is hereby granted for evaluation only. NO REDISTRIBUTION OF THIS SOFTWARE.',
    `${apacheText}Extra terms`,
    mitText.replace('without restriction', 'for evaluation only'),
    mitText + apacheText,
    mitText.replace('BackendCat', 'X\nNoncommercial only'),
  ]) {
    const licence = classify(text);
    const row = familyOf(example('a', licence, 'refl'), example('b', licence, 'grind'));
    assert.equal(row.status, FamilyStatus.LINK_ONLY);
    assert.equal(row.statement, null);
  }
});

test('the nearest directory wins and SPDX cannot override ambiguous or conflicting texts', () => {
  const licenceFor = directoryLicences(
    ['LICENSE', 'lib/LICENSE', 'lib/COPYING', 'test/LICENSE'].map((path) => ({ path })),
    ({ path }) => (path.startsWith('test/') ? 'MIT with changes' : mitText),
  );
  assert.equal(licenceFor('src/a.antt'), Licence.MIT);
  assert.equal(licenceFor('lib/inner/a.antt'), null);
  assert.equal(licenceFor('test/a.antt'), Licence.CUSTOM);

  const tag = '-- SPDX-License-Identifier: MIT\n';
  for (const fallback of [null, Licence.CUSTOM, Licence.APACHE]) {
    assert.equal(fileLicence(tag, fallback), Licence.CUSTOM);
  }
  assert.equal(fileLicence(tag + tag, Licence.MIT), Licence.CUSTOM);
  assert.equal(fileLicence(tag, Licence.MIT), Licence.MIT);
});

test('cold harvests recognize baseline fingerprints and the registry link for family.78', () => {
  const cards = readAllCards();
  const { fingerprint } = cards.find((card) => card.id === 'family.78')!;
  assert.match(fingerprint, /^0aa002e9e668/);
  const baseline = readBaseline();
  assert.equal(baseline.length, 180);
  assert.ok(baseline.includes(fingerprint));

  const pair = [example('a', Licence.MIT, 'refl'), example('b', Licence.MIT, 'grind')];
  const copies = pair.map((candidate) => ({ ...candidate, fingerprint }));
  const [row] = group(copies, cards);
  assert.equal(row.status, FamilyStatus.KNOWN);
  assert.equal(row.family, 'family.78');
  assert.equal(row.target, 'rattle_lemmas.Slice.take-append-add');
  assert.throws(() => select([row], fingerprint, cards, []));

  assert.equal(group(copies, [], new Set(baseline))[0].status, FamilyStatus.KNOWN);
});

test('known evidence needs a permissive source and no current answer to enter promotion', () => {
  const pair = [example('a', Licence.MIT, 'refl'), example('b', Licence.MIT, 'grind')];
  const known = pair[0].fingerprint;
  const baseline = new Set([known]);
  const link: Family = {
    id: 'family.1',
    name: 'family.1',
    kind: Kind.LINK_ONLY,
    fingerprint: 'a'.repeat(64),
    witness: null,
    statement: null,
    area: 'Other',
    names: [],
    checked: false,
    rattle: 'b'.repeat(40),
    sources: [],
    alsoProvedBy: 0,
  };
  const catalog = [link];

  for (const fingerprint of [known, link.fingerprint]) {
    const prefix = fingerprint.slice(0, 12);
    const copies = pair.map((candidate) => ({ ...candidate, fingerprint }));
    const [row] = group(copies, catalog, baseline);

    assert.equal(row.status, FamilyStatus.KNOWN);
    assert.equal(select([row], prefix, catalog, []), row);
    assert.throws(() => select([row], prefix, catalog, [fingerprint]), /retired/);
    assert.throws(() => select([{ ...row, statement: null }], prefix, catalog, []), /permissive/);
    assert.throws(() => select([{ ...row, target: 'answer' }], prefix, catalog, []), /answer/);
    const restricted = { ...row, source: { ...row.source, licence: Licence.CUSTOM } };
    assert.throws(() => select([restricted], prefix, catalog, []));
  }

  const { fingerprint } = link;
  const answered = { ...familyOf(...pair), fingerprint };
  const promotedLink = { ...link, library: 'test.fact' };
  assert.throws(() => select([answered], fingerprint, [promotedLink], []), /answer/);
});

test('indexed families, declarations and tactics block promotion', () => {
  const cards = readAllCards();
  const family = familyOf(example('a', Licence.MIT, 'refl'), example('b', Licence.MIT, 'grind'));
  for (const id of [
    'family.78',
    'rattle_lemmas.Slice.take-append-add',
    'native.List.take-length',
    'tactic.and-right',
  ]) {
    const { fingerprint } = cards.find((card) => card.id === id)!;
    const known = { ...family, fingerprint, status: FamilyStatus.KNOWN };
    assert.throws(() => select([known], fingerprint, cards, []), /answer/);
  }
});

test('two owners with one proof cannot qualify by changing a digest at a repeated location', () => {
  const original = example('a', Licence.MIT, 'refl');
  const sameProof = example('b', Licence.MIT, 'refl');
  const duplicate = movedTo(original, { repo: 'A/r' });
  const altered = { ...duplicate, proof: 'e'.repeat(64) };

  assert.throws(() => group([original, duplicate, sameProof], []), /Duplicate source/);
  assert.throws(() => group([original, altered, sameProof], []), /Conflicting/);
});

test('identical forks preserve attribution but supply just one proof body', () => {
  const original = example('a', Licence.MIT, 'refl');
  const fork = movedTo(original, { repo: 'fork/r' });

  assert.deepEqual(group([original, fork], []), []);
  assert.throws(() => group([original, { ...fork, proof: 'f'.repeat(64) }], []), /Conflicting/);

  const row = familyOf(original, fork, example('c', Licence.MIT, 'grind'));
  assert.equal(row.witnesses.length, 2);
  assert.equal(row.owners, 3);
});

test('a Prelude witness requires a reviewed destination module', () => {
  const lines = (proof: string) => [
    'from RattleGenerated.Prelude use ℕ, ◌+◌, ◌≡◌, refl',
    'pub offset_test : (n : ℕ) → n + 731 ≡ n + 731',
    `offset_test n = ${proof}`,
    '',
  ];
  const row = familyOf(
    extractFirst('a', Licence.MIT, lines('refl')),
    extractFirst('b', Licence.MIT, lines('grind')),
  );
  const input = Buffer.from(lines('refl').join('\n'));
  assert.equal(row.fingerprint.slice(0, 12), 'b82a8a6163a7');

  for (const name of [undefined, 'Prelude', 'Lib', 'Vendor', '../Other']) {
    assert.throws(() => prepare(row, input, Licence.MIT, [], name), /--module/);
  }

  const prepared = prepare(row, input, Licence.MIT, [], 'Offsets');
  assert.equal(prepared.id, 'rattle_lemmas.Offsets.offset_test');
  assert.match(appendDeclaration('', prepared), /use rattle_lemmas.Vendor.RattleGenerated/);
});
