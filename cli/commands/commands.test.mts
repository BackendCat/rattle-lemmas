import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { closeSync, existsSync, openSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { ROOT } from '../paths.mts';
import { QueryMode } from '../query/query.mts';
import { followUp } from '../show/shell.mts';
import { cli } from '../testing.mts';
import { Command, ExitCode } from './options.mts';

test('a failed output write makes the command fail', { skip: !existsSync('/dev/full') }, (t) => {
  const full = openSync('/dev/full', 'w');
  t.after(() => closeSync(full));
  const run = spawnSync(
    process.execPath,
    ['--import', 'tsx', join(ROOT, 'cli/cli.mts'), 'show', '--json', 'native.List.drop-drop'],
    { encoding: 'utf8', stdio: ['ignore', full, 'pipe'] },
  );

  assert.equal(run.status, ExitCode.CANNOT_RUN);
  assert.match(run.stderr, /ENOSPC/);
});

test('show accepts an id pasted with spaces', () => {
  const id = 'native.List.drop-drop';
  const { status, stdout, stderr } = cli(Command.SHOW, '--json', ` ${id} `);

  assert.equal(status, ExitCode.FOUND, stderr);
  assert.equal(JSON.parse(stdout).id, id);
});

test('an option after -- is searched for as a name', () => {
  for (const [word, expected] of [
    ['--help', ExitCode.NOTHING_FOUND],
    ['-h', ExitCode.FOUND],
  ] as const) {
    const { status, stdout } = cli(Command.FIND, '--json', '--', word);

    assert.equal(status, expected);
    assert.equal(JSON.parse(stdout).readAs, QueryMode.NAME);
  }
});

test('a definition miss can still be a lemma name', () => {
  for (const name of ['native.List.drop-drop', 'drop_none']) {
    const { status, stdout } = cli(Command.FIND, '--as', QueryMode.USES, name);

    assert.equal(status, ExitCode.NOTHING_FOUND);
    assert.match(stdout, /Read as definitions/);
    assert.match(stdout, /find --as name/);
    assert.doesNotMatch(stdout, /No lemma/);
  }
});

test('Bash passes suggested ids as one literal argument after --', () => {
  for (const id of ['native.Examples.a<b', "doesn't", 'two words', '-unknown', '$(exit 4)']) {
    const script = `function npx { printf "%s\\n" "$@"; }\n${followUp(Command.SHOW, '--', id)}`;
    const { status, stdout, stderr } = spawnSync('bash', ['-c', script], { encoding: 'utf8' });

    assert.equal(status, 0, stderr);
    assert.equal(stdout, `-y\nrattle-lemmas\nshow\n--\n${id}\n`);
  }
});

test('find says after the results how many equal matches are not shown', () => {
  const { equalMatchesNotShown } = JSON.parse(
    cli(Command.FIND, '--json', 'neg (neg a) = a').stdout,
  );
  const { stdout } = cli(Command.FIND, 'neg (neg a) = a');

  assert.ok(equalMatchesNotShown > 1);
  assert.match(
    stdout,
    new RegExp(`\\n\\nNot shown: ${equalMatchesNotShown} more lemmas .*\\n\\n.*show --`),
  );
  assert.doesNotMatch(cli(Command.FIND, 'length (reverse xs) = length xs').stdout, /Not shown/);
});

test('find quotes a suggested id with shell characters', () => {
  const command = followUp(Command.SHOW, '--', 'native.Examples.a<b');

  assert.ok(cli(Command.FIND, 'a<b').stdout.includes(command));
});

test('a private family suggests a usable related proof and keeps the witness in show', () => {
  const found = cli(Command.FIND, 'family.70').stdout;
  const shown = cli(Command.SHOW, 'family.70').stdout;

  assert.match(found, /Evidence from family\.70/);
  assert.match(found, /Related proof: npx -y rattle-lemmas show -- tactic\.eight/);
  assert.doesNotMatch(found, /Project settings|length xs/);
  assert.match(shown, /length xs/);
});

test('a miss does not suggest a search that finds nothing', () => {
  for (const query of ['(a b : Nat) -> b < a -> a < b', 'rotate (b : Bag) = cycle b']) {
    const { status, stdout } = cli(Command.FIND, query);

    assert.equal(status, ExitCode.NOTHING_FOUND);
    assert.doesNotMatch(stdout, /rattle-lemmas find|length reverse/);
  }

  const { stderr } = cli(Command.SHOW, 'rattle_lemmas.Prelude.le_replicate0');
  assert.doesNotMatch(stderr, /rattle-lemmas find/);
});

test('an unknown id suggests a search by its short name that works', () => {
  const { status, stderr } = cli(Command.SHOW, 'rattle_lemmas.Bits.fewer_zeros');
  assert.equal(status, ExitCode.WRONG_INPUT);
  assert.match(stderr, /npx -y rattle-lemmas find --as name -- fewer_zeros/);

  const suggested = cli(Command.FIND, '--as', QueryMode.NAME, '--', 'fewer_zeros');
  assert.equal(suggested.status, ExitCode.FOUND);
});

test('a missing command shows help but an empty argument is invalid', () => {
  assert.equal(cli().status, ExitCode.FOUND);
  const { status, stderr } = cli('');
  assert.equal(status, ExitCode.WRONG_INPUT);
  assert.match(stderr, /empty command/i);
});

test('a private proof points to the complete tactic example', () => {
  const id = 'Rattle.core.crate.proofs.Numbers.Elementary.Nearest.Powers.order';
  const { status, stdout } = cli(Command.SHOW, id);
  assert.equal(status, ExitCode.FOUND);
  assert.ok(stdout.includes(followUp(Command.SHOW, '--', 'tactic.order')));
  assert.doesNotMatch(stdout, /Save as src\/Lib.antt/);
  const guide = JSON.parse(cli(Command.SHOW, '--json', id).stdout);
  assert.ok(guide.instead.imports.length);
  for (const line of guide.instead.imports) assert.ok(stdout.includes(line));
  assert.match(cli(Command.SHOW, 'tactic.order').stdout, /Save as src\/Lib.antt/);
});

test('a crate export is unavailable only to a standalone project', () => {
  const id = 'Rattle.access.specs.Shape.with_operands';
  for (const command of [Command.FIND, Command.SHOW]) {
    const { status, stdout } = cli(command, id);
    assert.equal(status, ExitCode.FOUND);
    assert.match(stdout, /rattle-private, no standalone import/);
    assert.match(stdout, /Rattle exports it/);
  }
});
