import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { signature } from '../../cli/catalog/card.mts';
import { readAllCards } from '../../cli/catalog/read-index.mts';
import { prepare, readWitness, select } from '../library/promotion.mts';
import { extract, group, parseFile } from './candidates.mts';
import { classify, directoryLicences, fileLicence } from './licence.mts';
import { propose } from './review.mts';
import { REVIEWED_BASELINE } from './state.mts';

function example(owner: string, licence: string | null, proof: string, variable = 'n') {
  const parsed = parseFile(
    Buffer.from(
      [
        'from Prim.Native.Nat use \u2115',
        'from std.Path use \u25cc\u2261\u25cc',
        `pub fact : (${variable} : \u2115) \u2192 ${variable} \u2261 ${variable}`,
        `fact ${variable} = ${proof}`,
      ].join('\n'),
    ),
  );
  assert.ok(typeof parsed !== 'string');
  const commit = createHash('sha256').update(parsed.body).digest('hex');
  return extract(parsed, { repo: `${owner}/r`, commit, path: 'Test.antt', licence })[0];
}

test('distinct owners, definitions and proof texts matter, binder spelling does not', () => {
  const a = example('a', 'MIT', 'refl');
  const b = example('b', 'MIT', 'grind only', 'x');
  assert.equal(a.fingerprint, b.fingerprint);
  assert.notEqual(a.fingerprint, signature(a.statement!).fingerprint);
  assert.deepEqual(group([a, { ...b, source: { ...b.source, repo: 'A/other' } }], []), []);
  assert.deepEqual(group([a, example('b', 'MIT', 'refl')], []), []);
  assert.deepEqual(group([a, b], []), group([b, a], []));
  assert.equal(group([a, b], [])[0].source.repo, 'a/r');
  const cards = readAllCards();
  for (const home of ['rattle-lemmas', 'rattle', 'rattle-private']) {
    const card = cards.find((c) => c.kind === home && !('proof' in c))!;
    const rows = [a, b].map((c) => ({ ...c, fingerprint: card.fingerprint }));
    assert.equal(group(rows, [card])[0].status, home === 'rattle-lemmas' ? 'registry' : 'upstream');
  }
});

test('a push or line shift adds no witness, while another proof, file or fork counts', () => {
  const a = example('a', 'MIT', 'refl');
  const b = example('b', 'MIT', 'grind');
  const scan = [{ ...a, source: { ...a.source, line: 55 } }, a, b];
  const first = propose([], [], group(scan, []), scan);
  assert.deepEqual(first.rows[0].witnesses, [b.source]);
  assert.deepEqual(
    first.evidence.map((row) => row.source),
    [a.source, b.source],
  );
  const moved = { ...a, source: { ...a.source, repo: 'A/r', commit: '1'.repeat(40), line: 20 } };
  const second = propose(first.rows, [], [], [moved]);
  assert.deepEqual(second.witnesses, []);
  assert.deepEqual(second.evidence, []);
  const changed = example('a', 'MIT', 'grind only');
  const fork = { ...a, source: { ...a.source, repo: 'fork/r' } };
  const file = { ...a, source: { ...a.source, path: 'More.antt' } };
  const extra = propose(first.rows, [], [], [changed, fork, file]);
  assert.equal(extra.witnesses.length, 3);
  const again = propose(
    first.rows,
    extra.witnesses,
    [],
    [{ ...changed, source: { ...changed.source, commit: '2'.repeat(40) } }],
  );
  assert.deepEqual(again.witnesses, extra.witnesses);
  assert.deepEqual(again.evidence, []);
});

test('only permissive statements survive, even if the shortest proof is restricted', () => {
  const a = example('a', null, 'refl');
  const b = example('b', 'GPL-3.0', 'grind');
  assert.equal(
    classify('MIT License Copyright X\nPermission is hereby granted\nSOFTWARE.\nExtra terms'),
    'custom',
  );
  assert.equal(group([a, b], [])[0].status, 'link-only');
  assert.equal(a.statement, null);
  assert.equal(b.statement, null);
  const c = example('c', 'Apache-2.0', 'grind only');
  assert.deepEqual(group([a, b, c], [])[0].source, c.source);
});

test('skip malformed input and balance delimiters outside comments and byte literals', () => {
  assert.equal(parseFile(Buffer.from([255])), 'invalid-utf8');
  assert.equal(parseFile(Buffer.from('f : (')), 'unbalanced');
  assert.equal(parseFile(Buffer.from('{- {- comment -}')), 'unbalanced');
  const body = "bytes = [ b']', b'\"', b'{' ]";
  const parsed = parseFile(Buffer.from(`${body} {- {- ( -} -} -- ]`));
  assert.ok(typeof parsed !== 'string');
  assert.equal(parsed.source.trim(), body);
});

test('promotion rechecks provenance, statement and definitions before copying', () => {
  const a = example('a', 'MIT', 'refl');
  const b = example('b', 'MIT', 'grind only', 'x');
  const row = group([a, b], [])[0];
  assert.equal(select([row], row.fingerprint.slice(0, 8), [], []), row);
  assert.throws(() => select([row, row], row.fingerprint, [], []), /one family/);
  assert.throws(
    () => select([{ ...row, status: 'link-only' }], row.fingerprint, [], []),
    /permissive/,
  );
  const body = Buffer.from(
    [
      'from Prim.Native.Nat use \u2115',
      'from std.Path use \u25cc\u2261\u25cc, refl',
      'fact : (n : \u2115) \u2192 n \u2261 n',
      'fact n = refl',
      'unrelated : Bool',
      'unrelated = true',
    ].join('\n'),
  );
  const { append, snapshot } = prepare(row, body, 'MIT');
  assert.equal(snapshot.statement, row.statement);
  assert.match(append(''), /-- Author: a\/r .*Test.antt \(line 3, MIT\)\npub fact /);
  assert.doesNotMatch(append(''), /unrelated/);
  const withHelper = Buffer.from(
    body.toString().replace('fact :', 'pub help : Type 0 \u2261 Type 0\nhelp = refl\nfact :'),
  );
  const moved = { ...row, source: { ...row.source, line: 5 } };
  const proof = prepare(moved, withHelper, 'MIT', ['help']).append('');
  assert.match(proof, /line 3, MIT\)\nhelp :/);
  assert.doesNotMatch(proof, /pub help/);
  assert.throws(() => prepare(moved, withHelper, 'MIT', ['missing']), /earlier helper/);
  const withCore = Buffer.from(
    body
      .toString()
      .replace(', refl', ', refl\nfrom Rattle.core.specs.Numbers.Bits use count_ones')
      .replace('= refl', '= count_ones'),
  );
  const extended = prepare({ ...row, source: { ...row.source, line: 4 } }, withCore, 'MIT');
  const alias = 'use rattle_lemmas.Vendor.Rattle\n';
  const imported = 'from Rattle.core.specs.Numbers.Bits use count_ones';
  assert.ok(extended.append('').includes(`${alias}from Prim.Native.Nat`));
  const reused = extended.append(
    `-- Header\nfrom std.Path use refl\n${alias}pub earlier : Type 1\nearlier = Type 0\n`,
  );
  assert.equal(reused.split(alias).length, 2);
  assert.ok(reused.indexOf(imported) > reused.indexOf(alias));
  const existing =
    '-- Header\nfrom Prim.Native.Nat use \u2115\n\npub earlier : Type 1\nearlier = Type 0\n';
  const updated = append(existing);
  assert.ok(updated.indexOf('from std.Path') < updated.indexOf('pub earlier'));
  assert.equal(updated.match(/from Prim.Native.Nat/g)?.length, 1);
  assert.equal(updated.match(/from std.Path/g)?.length, 1);
  assert.throws(() => prepare(row, body, null), /licence/);
  assert.throws(() => prepare({ ...row, statement: 'different' }, body, 'MIT'), /changed/);
  assert.throws(() => prepare({ ...row, fingerprint: '0' }, body, 'MIT'), /fingerprint/);
});

test('promotion walks pinned directories and respects nested licences', async () => {
  const row = group([example('a', 'MIT', 'refl'), example('b', 'MIT', 'grind')], [])[0];
  row.source.path = 'spec/Test.antt';
  const directory = 'b'.repeat(40);
  const file = 'c'.repeat(40);
  const licence = 'd'.repeat(40);
  const trees = [
    [
      { mode: '100644', path: 'LICENSE', sha: 'e'.repeat(40) },
      { mode: '040000', path: 'spec', sha: directory },
    ],
    [
      { mode: '100644', path: 'COPYING', sha: licence },
      { mode: '100644', path: 'Test.antt', sha: file },
    ],
  ];
  const request = async (path: string) => {
    assert.ok(!path.includes('?recursive'));
    if (path.endsWith(licence)) {
      return new Response(readFileSync(new URL('../../docs/Apache-2.0.txt', import.meta.url)));
    }
    if (path.endsWith('f'.repeat(40))) return new Response('Example authors\n\nFork contributors');
    if (path.endsWith('1'.repeat(40))) return new Response('Nested notice');
    if (path.endsWith(file)) return new Response('source');
    return Response.json({ tree: trees[path.endsWith(directory) ? 1 : 0], truncated: false });
  };
  await assert.rejects(readWitness(row, request), /NOTICE/);
  const notice = 'f'.repeat(40);
  trees[0].push({ mode: '100644', path: 'NOTICE', sha: notice });
  trees[1].push({ mode: '100644', path: 'NOTICE.md', sha: '1'.repeat(40) });
  const { input, fallback, attribution } = await readWitness(row, request);
  assert.equal(attribution.file, 'NOTICE');
  assert.deepEqual(attribution.notices, ['Example authors\n\nFork contributors', 'Nested notice']);
  assert.ok(attribution.text.includes('Example authors\n\nFork contributors\n\nNested notice'));
  const mit = readFileSync(new URL('../../LICENSE', import.meta.url), 'utf8');
  const other = await readWitness(row, async (path) =>
    path.endsWith(licence) ? new Response(mit) : request(path),
  );
  assert.equal(other.attribution.file, 'docs/MIT-notices.txt');
  assert.ok(other.attribution.text.includes(mit.trim()));
  assert.deepEqual(other.attribution.notices, []);
  trees[1].shift();
  trees[0].shift();
  await assert.rejects(readWitness(row, request), /licence/);
  assert.equal(input.toString(), 'source');
  assert.equal(fallback, 'Apache-2.0');
  trees[0][0].mode = '120000';
  await assert.rejects(readWitness(row, request), /directory/);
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
  const apache = readFileSync(new URL('../../docs/Apache-2.0.txt', import.meta.url), 'utf8');
  const mit = readFileSync(new URL('../../LICENSE', import.meta.url), 'utf8');
  assert.equal(classify(apache.replace(/\s+/g, ' ')), 'Apache-2.0');
  assert.equal(classify(mit.replace('BackendCat', 'Example Team')), 'MIT');
  for (const text of [
    'Apache License Version 2.0, January 2004\nAdditional condition: non-commercial use only.',
    'MIT License Copyright A\nPermission is hereby granted for evaluation only. NO REDISTRIBUTION OF THIS SOFTWARE.',
    `${apache}Extra terms`,
    mit.replace('without restriction', 'for evaluation only'),
    mit + apache,
    mit.replace('BackendCat', 'X\nNoncommercial only'),
  ]) {
    const licence = classify(text);
    const row = group([example('a', licence, 'refl'), example('b', licence, 'grind')], [])[0];
    assert.equal(row.status, 'link-only');
    assert.equal(row.statement, null);
  }
});

test('the nearest directory wins and SPDX cannot override ambiguous or conflicting texts', () => {
  const terms = readFileSync(new URL('../../LICENSE', import.meta.url), 'utf8');
  const licenceFor = directoryLicences(
    ['LICENSE', 'lib/LICENSE', 'lib/COPYING', 'test/LICENSE'].map((path) => ({ path })),
    (path) => (path.startsWith('test/') ? 'MIT with changes' : terms),
  );
  assert.equal(licenceFor('src/a.antt'), 'MIT');
  assert.equal(licenceFor('lib/inner/a.antt'), null);
  assert.equal(licenceFor('test/a.antt'), 'custom');
  const tag = '-- SPDX-License-Identifier: MIT\n';
  for (const fallback of [null, 'custom', 'Apache-2.0']) {
    assert.equal(fileLicence(tag, fallback), 'custom');
  }
  assert.equal(fileLicence(tag + tag, 'MIT'), 'custom');
  assert.equal(fileLicence(tag, 'MIT'), 'MIT');
});

test('cold harvests recognize baseline fingerprints and the registry link for family.78', () => {
  const cards = readAllCards();
  const fingerprint = cards.find((c) => c.id === 'family.78')!.fingerprint;
  assert.match(fingerprint, /^0aa002e9e668/);
  const baseline = REVIEWED_BASELINE;
  assert.equal(baseline.length, 180);
  assert.ok(baseline.includes(fingerprint));
  const copies = [example('a', 'MIT', 'refl'), example('b', 'MIT', 'grind')].map((c) => ({
    ...c,
    fingerprint,
  }));
  const [row] = group(copies, cards);
  assert.equal(row.status, 'known');
  assert.equal(row.family, 'family.78');
  assert.equal(row.target, 'rattle_lemmas.Slice.take-append-add');
  assert.throws(() => select([row], fingerprint, cards, []));
  assert.equal(group(copies, [], new Set(baseline))[0].status, 'known');
});

test('known evidence needs a permissive source and no current answer to enter promotion', () => {
  const pair = [example('a', 'MIT', 'refl'), example('b', 'MIT', 'grind')];
  const known = pair[0].fingerprint;
  const baseline = new Set([known]);
  const link = {
    id: 'family.1',
    name: 'family.1',
    kind: 'link-only' as const,
    fingerprint: 'a'.repeat(64),
    witness: null,
    statement: null,
    area: 'Other',
    names: [],
    checked: false,
    rattle: 'b'.repeat(40),
    sources: [],
    also_proved_by: 0,
  };
  const catalog = [link];
  for (const fingerprint of [known, link.fingerprint]) {
    const prefix = fingerprint.slice(0, 12);
    const [row] = group(
      pair.map((c) => ({ ...c, fingerprint })),
      catalog,
      baseline,
    );
    assert.equal(row.status, 'known');
    assert.equal(select([row], prefix, catalog, []), row);
    assert.throws(() => select([row], prefix, catalog, [fingerprint]), /retired/);
    assert.throws(() => select([{ ...row, statement: null }], prefix, catalog, []), /permissive/);
    assert.throws(() => select([{ ...row, target: 'answer' }], prefix, catalog, []), /answer/);
    assert.throws(() =>
      select([{ ...row, source: { ...row.source, licence: 'custom' } }], prefix, catalog, []),
    );
  }
  const [base] = group(pair, []);
  assert.throws(
    () =>
      select(
        [{ ...base, fingerprint: link.fingerprint }],
        link.fingerprint,
        [{ ...link, library: 'test.fact' }],
        [],
      ),
    /answer/,
  );
});

test('indexed families, declarations and tactics block promotion', () => {
  const cards = readAllCards();
  const [base] = group([example('a', 'MIT', 'refl'), example('b', 'MIT', 'grind')], []);
  for (const id of [
    'family.78',
    'rattle_lemmas.Slice.take-append-add',
    'native.List.take-length',
    'tactic.and-right',
  ]) {
    const { fingerprint } = cards.find((c) => c.id === id)!;
    assert.throws(
      () => select([{ ...base, fingerprint, status: 'known' }], fingerprint, cards, []),
      /answer/,
    );
  }
});

test('two owners with one proof cannot qualify by changing a digest at a repeated location', () => {
  const a = example('a', 'MIT', 'refl');
  const b = example('b', 'MIT', 'refl');
  const duplicate = { ...a, source: { ...a.source, repo: 'A/r' } };
  assert.throws(() => group([a, duplicate, b], []), /Duplicate source/);
  assert.throws(() => group([a, { ...duplicate, proof: 'e'.repeat(64) }, b], []), /Conflicting/);
});

test('identical forks preserve attribution but supply just one proof body', () => {
  const one = example('a', 'MIT', 'refl');
  const fork = { ...one, source: { ...one.source, repo: 'fork/r' } };
  assert.deepEqual(group([one, fork], []), []);
  assert.throws(() => group([one, { ...fork, proof: 'f'.repeat(64) }], []), /Conflicting/);
  const [row] = group([one, fork, example('c', 'MIT', 'grind')], []);
  assert.equal(row.witnesses.length, 2);
  assert.equal(row.owners, 3);
});

test('a Prelude witness requires a reviewed destination module', () => {
  const body = (proof: string) =>
    Buffer.from(
      [
        'from RattleGenerated.Prelude use \u2115, \u25cc+\u25cc, \u25cc\u2261\u25cc, refl',
        'pub offset_test : (n : \u2115) \u2192 n + 731 \u2261 n + 731',
        `offset_test n = ${proof}`,
        '',
      ].join('\n'),
    );
  const [row] = group(
    ['refl', 'grind'].map((proof, i) => {
      const parsed = parseFile(body(proof));
      assert.ok(typeof parsed !== 'string');
      return extract(parsed, {
        repo: `user${i}/r`,
        commit: String(i + 1).repeat(40),
        path: 'Test.antt',
        licence: 'MIT',
      })[0];
    }),
    [],
  );
  assert.equal(row.fingerprint.slice(0, 12), 'b82a8a6163a7');
  for (const name of [undefined, 'Prelude', 'Lib', 'Vendor', '../Other']) {
    assert.throws(() => prepare(row, body('refl'), 'MIT', [], name), /--module/);
  }
  const result = prepare(row, body('refl'), 'MIT', [], 'Offsets');
  assert.equal(result.id, 'rattle_lemmas.Offsets.offset_test');
  assert.match(result.append(''), /use rattle_lemmas.Vendor.RattleGenerated/);
});
