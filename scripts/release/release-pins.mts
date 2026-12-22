import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readJson } from '../../cli/paths.mts';

export function checkReleasePins(directory: string) {
  const { version } = readJson<{ version: string }>(join(directory, 'package.json'));
  for (const file of ['README.md', 'skill/SKILL.md', 'docs/USING.md']) {
    const text = readFileSync(join(directory, file), 'utf8');
    const install = `npm install rattle-lemmas@${version}`;
    const lines = text.split('\n').filter((line) => line.includes('rattle-lemmas@'));
    if (file === 'docs/USING.md' && !lines.includes(install)) {
      throw new Error(`${file} must use ${install}`);
    }
    if (lines.some((line) => line !== install) || /\/blob\/v\d+\./.test(text)) {
      throw new Error(`${file} must use unversioned examples and links`);
    }
  }
}
