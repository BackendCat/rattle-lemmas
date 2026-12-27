import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { ROOT } from '../../cli/paths.mts';
import { tempDir } from '../../cli/testing.mts';
import { Check, record } from '../shared/results.mts';
import { checkReleasePins } from './release-pins.mts';

const workflow = readFileSync(join(ROOT, '.github/workflows/release.yml'), 'utf8');
const guide = readFileSync(join(ROOT, 'docs/MAINTAINING.md'), 'utf8');
const blocks = [...guide.matchAll(/^```bash\n([\s\S]*?)^```$/gm)].map(([, text]) => text);
const manual = blocks.filter((text) => /^\s*npm publish\b/m.test(text));
assert.equal(manual.length, 1, 'Expected one Bash block with npm publish in docs/MAINTAINING.md');
const [bootstrap] = manual;
const digest = createHash('sha256').update('tested').digest('hex');

test('release pins external actions and builds checkers in a fresh target', () => {
  const setup = readFileSync(join(ROOT, '.github/actions/setup/action.yml'), 'utf8');
  for (const [, action] of (workflow + setup).matchAll(/uses: (\S+)/g)) {
    if (action === './.github/actions/setup') continue;
    assert.match(action, /@[0-9a-f]{40}$/);
  }

  assert.match(workflow, /uses: .\/\.github\/actions\/setup\s+with:\s+cache: 'false'/);
  assert.match(setup, /if: inputs.cache == 'true'\s+uses: actions\/cache@/);
  assert.match(
    workflow,
    /test ! -e target\s+cargo build --locked --release --target-dir target -p antt -p antt-core/,
  );
  assert.match(workflow, /artifact-ids: \$\{\{ needs.check.outputs.artifact \}\}/);
  assert.match(workflow, /EXPECTED: \$\{\{ needs.check.outputs.sha256 \}\}/);
  assert.match(workflow, /\n {2}publish:\n {4}if: github\.ref != 'refs\/tags\/v0\.2\.0'\n/);
  assert.doesNotMatch(guide, /npm pack\b/);
});

test('both release commands check the file digest before passing the same archive to npm', (t) => {
  const cwd = tempDir(t, 'release-');
  const scripts = [workflow.split('run: |\n').at(-1)!, bootstrap];
  const publishes = [workflow, bootstrap].flatMap(
    (text) => text.match(/\bnpm\b.*\bpublish\b/g) ?? [],
  );
  for (const script of scripts) {
    const published = publish(cwd, script, 'tested', digest);
    assert.equal(published.status, 0, published.stderr);
    assert.match(published.stdout, /^npm publish \.\/release\.tgz .*--ignore-scripts/m);

    for (const [bytes, expected] of [
      ['tampered', digest],
      ['tested', ''],
      ['tested', `${digest}  release.tgz`],
    ]) {
      const refused = publish(cwd, script, bytes, expected);
      assert.notEqual(refused.status, 0);
      assert.doesNotMatch(refused.stdout, /npm publish/);
    }
  }

  // Every other command that publishes would pass something that no script above has checked.
  record(Check.RELEASE, { total: publishes.length, passed: scripts.length });
});

test('manual bootstrap rejects an archive replaced during login', (t) => {
  const npm = `
    npm() {
      echo "npm $1"
      if [[ "$1" == login ]]; then echo replaced > release.tgz; fi
    }`;
  const refused = publish(tempDir(t, 'release-'), bootstrap, 'tested', digest, npm);

  assert.match(refused.stdout, /npm login/);
  assert.notEqual(refused.status, 0);
  assert.doesNotMatch(refused.stdout, /npm publish/);
});

test('release examples and links follow the manifest without changing historical snapshots', (t) => {
  checkReleasePins(ROOT);

  const cwd = tempDir(t, 'release-');
  mkdirSync(join(cwd, 'skill'));
  mkdirSync(join(cwd, 'docs'));
  writeFileSync(join(cwd, 'package.json'), JSON.stringify({ version: '0.1.1' }));
  const using = join(cwd, 'docs/USING.md');
  writeFileSync(using, 'npm install rattle-lemmas@0.1.1');

  const link = 'https://github.com/BackendCat/rattle-lemmas/blob/';
  const text = `npx -y rattle-lemmas find length take\n${link}${'a'.repeat(40)}/data/harvest/queue.jsonl`;
  const files = ['README.md', 'skill/SKILL.md'].map((file) => join(cwd, file));
  for (const file of files) {
    writeFileSync(file, text);
  }
  checkReleasePins(cwd);

  for (const file of files) {
    for (const stale of [
      'npx -y rattle-lemmas@0.1.1 find length take',
      `${link}v0.1.0/docs/USING.md`,
    ]) {
      writeFileSync(file, `${text}\n${stale}`);
      assert.throws(() => checkReleasePins(cwd), /must use/);
      writeFileSync(file, text);
    }
  }

  writeFileSync(using, 'npm install rattle-lemmas@0.1.0');
  assert.throws(() => checkReleasePins(cwd), /must use/);
});

/** Runs a release script on an archive, with a stand-in for npm that prints its arguments. */
function publish(
  cwd: string,
  script: string,
  bytes: string,
  expected: string,
  npm = 'npm() { echo "npm $*"; }',
) {
  writeFileSync(join(cwd, 'release.tgz'), bytes);
  return spawnSync('bash', ['-ec', `${npm}\n${script}`], {
    cwd,
    encoding: 'utf8',
    input: `${expected}\n`,
    env: { PATH: `${dirname(process.execPath)}:/usr/bin:/bin`, EXPECTED: expected },
  });
}
