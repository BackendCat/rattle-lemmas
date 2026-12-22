import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { ROOT } from '../../cli/paths.mts';
import { record } from '../checks/results.mts';
import { checkReleasePins } from './release-pins.mts';

const workflow = readFileSync(join(ROOT, '.github/workflows/release.yml'), 'utf8');
const guide = readFileSync(join(ROOT, 'docs/MAINTAINING.md'), 'utf8');

test('release pins external actions and builds checkers in a fresh target', () => {
  const setup = readFileSync(join(ROOT, '.github/actions/setup/action.yml'), 'utf8');
  for (const [, action] of (workflow + setup).matchAll(/uses: (\S+)/g)) {
    if (action !== './.github/actions/setup') assert.match(action, /@[0-9a-f]{40}$/);
  }
  assert.match(workflow, /uses: .\/\.github\/actions\/setup\s+with:\s+cache: 'false'/);
  assert.match(setup, /if: inputs.cache == 'true'\s+uses: actions\/cache@/);
  assert.match(
    workflow,
    /test ! -e target\s+cargo build --locked --release --target-dir target -p antt -p antt-core/,
  );
  assert.match(workflow, /artifact-ids: \$\{\{ needs.check.outputs.artifact \}\}/);
  assert.match(workflow, /EXPECTED: \$\{\{ needs.check.outputs.sha256 \}\}/);
  assert.doesNotMatch(guide, /npm pack\b/);
});

test('both release commands check the file digest before passing the same archive to npm', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'release-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const digest = createHash('sha256').update('tested').digest('hex');
  const scripts = [
    workflow.split('run: |\n').at(-1)!,
    guide.split('### First version')[1].split('```bash\n')[1].split('```')[0],
  ];
  let passed = 0;
  for (const script of scripts) {
    for (const [bytes, expected, pass] of [
      ['tested', digest, true],
      ['tampered', digest, false],
      ['tested', '', false],
      ['tested', `${digest}  release.tgz`, false],
    ] as const) {
      writeFileSync(join(cwd, 'release.tgz'), bytes);
      const result = spawnSync(
        'bash',
        [
          '-ec',
          `
        npm() { echo "npm $*"; }
        ${script}
      `,
        ],
        {
          cwd,
          encoding: 'utf8',
          input: `${expected}\n`,
          env: { PATH: `${dirname(process.execPath)}:/usr/bin:/bin`, EXPECTED: expected },
        },
      );
      if (pass) {
        assert.equal(result.status, 0, result.stderr);
        assert.match(result.stdout, /^npm publish \.\/release\.tgz .*--ignore-scripts/m);
      } else {
        assert.notEqual(result.status, 0);
        assert.doesNotMatch(result.stdout, /npm publish/);
      }
    }
    passed++;
  }
  record('release', { total: scripts.length, passed });
});

test('manual bootstrap rejects an archive replaced during login', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'release-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  writeFileSync(join(cwd, 'release.tgz'), 'tested');
  const script = guide.split('### First version')[1].split('```bash\n')[1].split('```')[0];
  const result = spawnSync(
    'bash',
    [
      '-ec',
      `
    npm() {
      echo "npm $1"
      if [[ "$1" == login ]]; then echo replaced > release.tgz; fi
    }
    ${script}
  `,
    ],
    { cwd, encoding: 'utf8', input: `${createHash('sha256').update('tested').digest('hex')}\n` },
  );
  assert.match(result.stdout, /npm login/);
  assert.notEqual(result.status, 0);
  assert.doesNotMatch(result.stdout, /npm publish/);
});

test('release examples and links follow the manifest without changing historical snapshots', (t) => {
  checkReleasePins(ROOT);
  const cwd = mkdtempSync(join(tmpdir(), 'release-docs-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  mkdirSync(join(cwd, 'skill'));
  writeFileSync(join(cwd, 'package.json'), JSON.stringify({ version: '0.1.1' }));
  const link = 'https://github.com/BackendCat/rattle-lemmas/blob/';
  mkdirSync(join(cwd, 'docs'));
  const install = join(cwd, 'docs/USING.md');
  writeFileSync(install, 'npm install rattle-lemmas@0.1.1');
  const text = `npx -y rattle-lemmas find length take\n${link}${'a'.repeat(40)}/data/queue.jsonl`;
  for (const file of ['README.md', 'skill/SKILL.md']) writeFileSync(join(cwd, file), text);
  checkReleasePins(cwd);
  for (const file of ['README.md', 'skill/SKILL.md']) {
    for (const stale of [
      'npx -y rattle-lemmas@0.1.1 find length take',
      `${link}v0.1.0/docs/USING.md`,
    ]) {
      writeFileSync(join(cwd, file), `${text}\n${stale}`);
      assert.throws(() => checkReleasePins(cwd), /must use/);
      writeFileSync(join(cwd, file), text);
    }
  }
  writeFileSync(install, 'npm install rattle-lemmas@0.1.0');
  assert.throws(() => checkReleasePins(cwd), /must use/);
});
