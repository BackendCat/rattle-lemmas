import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { root } from '../paths.mts';
import { followUp } from '../show/shell.mts';

function cli(...args: string[]) {
  return spawnSync(process.execPath, ['--import', 'tsx', 'cli/cli.mts', ...args], {
    cwd: root,
    encoding: 'utf8',
  });
}

test('show accepts a pasted id and -- ends option processing', () => {
  const id = 'native.List.drop-drop';
  const show = cli('show', '--json', ` ${id} `);
  assert.equal(show.status, 0, show.stderr);
  assert.equal(JSON.parse(show.stdout).id, id);
  for (const word of ['--help', '-h']) {
    const miss = cli('find', '--json', '--', word);
    assert.equal(miss.status, word === '--help' ? 1 : 0);
    assert.equal(JSON.parse(miss.stdout).readAs, 'name');
  }
});

test('a definition miss can still be a lemma name', () => {
  for (const name of ['native.List.drop-drop', 'drop_none']) {
    const miss = cli('find', '--as', 'uses', name);
    assert.equal(miss.status, 1);
    assert.match(miss.stdout, /Read as definitions/);
    assert.match(miss.stdout, /find --as name/);
    assert.doesNotMatch(miss.stdout, /No lemma/);
  }
});

test('Bash passes suggested ids as one literal argument after --', () => {
  for (const id of ['native.Examples.a<b', "doesn't", 'two words', '-unknown', '$(exit 4)']) {
    const line = followUp('show', '--', id);
    if (id.startsWith('native')) assert.ok(cli('find', 'a<b').stdout.includes(line));
    const run = spawnSync('bash', ['-c', `function npx { printf "%s\\n" "$@"; }\n${line}`], {
      encoding: 'utf8',
    });
    assert.equal(run.status, 0, run.stderr);
    assert.equal(run.stdout, `-y\nrattle-lemmas\nshow\n--\n${id}\n`);
  }
});

test('a private family suggests a usable related proof and keeps the witness in show', () => {
  const find = cli('find', 'family.70').stdout;
  assert.match(find, /Evidence from family\.70/);
  assert.match(find, /Related proof: npx -y rattle-lemmas show -- tactic\.eight/);
  assert.doesNotMatch(find, /Project settings|length xs/);
  assert.match(cli('show', 'family.70').stdout, /length xs/);
});

test('miss advice uses only productive searches on the original terms', () => {
  for (const query of ['(a b : Nat) -> b < a -> a < b', 'rotate (b : Bag) = cycle b']) {
    const miss = cli('find', query);
    assert.equal(miss.status, 1);
    assert.doesNotMatch(miss.stdout, /rattle-lemmas find|length reverse/);
  }
  assert.doesNotMatch(
    cli('show', 'rattle_lemmas.Prelude.le_replicate0').stderr,
    /rattle-lemmas find/,
  );
  const recovery = cli('show', 'rattle_lemmas.Bits.fewer_zeros');
  assert.equal(recovery.status, 2);
  assert.match(recovery.stderr, /npx -y rattle-lemmas find --as name -- fewer_zeros/);
  assert.equal(cli('find', '--as', 'name', '--', 'fewer_zeros').status, 0);
});
