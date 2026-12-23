/**
 * Checks the versions in the documents that ship: the guide installs the packaged version, and
 * no other command or link names one.
 * @module
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readJson } from '../../cli/paths.mts';

const INSTALL_GUIDE = 'docs/USING.md';

export function checkReleasePins(directory: string) {
  const { version } = readJson<{ version: string }>(join(directory, 'package.json'));
  const install = `npm install rattle-lemmas@${version}`;
  const guide = readFileSync(join(directory, INSTALL_GUIDE), 'utf8');
  if (!guide.split('\n').includes(install)) {
    throw new Error(`${INSTALL_GUIDE} must use ${install}`);
  }

  for (const file of ['README.md', 'skill/SKILL.md', INSTALL_GUIDE]) {
    const text = readFileSync(join(directory, file), 'utf8');
    const pinned = text.split('\n').filter((line) => line.includes('rattle-lemmas@'));
    if (pinned.some((line) => line !== install) || /\/blob\/v\d+\./.test(text)) {
      throw new Error(`${file} must use unversioned examples and links`);
    }
  }
}
