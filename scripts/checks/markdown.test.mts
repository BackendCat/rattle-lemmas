import assert from 'node:assert/strict';
import { existsSync, globSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { ROOT } from '../../cli/paths.mts';

const MAX_PARAGRAPH = 500;

const documents = globSync('{*,{cli,docs,scripts,skill}/**/*,data/*}.md', { cwd: ROOT });
const read = (file: string) => readFileSync(join(ROOT, file), 'utf8');
const proseOf = (text: string) => text.replace(/^ *```[\s\S]*?^ *```$|`[^`\n]+`/gm, 'code');

test('documents have short paragraphs, "-" for lists and ASCII punctuation', () => {
  for (const file of documents) {
    const prose = proseOf(read(file));
    assert.doesNotMatch(prose, /^ *[*+] /m, file);
    assert.doesNotMatch(prose, /[\u2010-\u2026\u2190-\u21ff]|\p{Emoji_Presentation}/u, file);

    const text = prose.replace(/^ *[|<].*$|\]\([^)]*\)/gm, '');
    const paragraphs = text.split(/\n\s*\n|\n(?= *(?:-|\d+\.) )/);
    const long = paragraphs.filter((paragraph) => paragraph.length > MAX_PARAGRAPH);
    assert.deepEqual(long, [], file);
  }
});

test('links between documents lead to a file and a heading', () => {
  for (const file of documents) {
    for (const [link, path, id] of proseOf(read(file)).matchAll(/\]\((?!http)([^)#]*)#?(.*?)\)/g)) {
      const target = path ? join(dirname(file), path) : file;
      assert.ok(existsSync(join(ROOT, target)), `${file} ${link}`);
      assert.ok(!id || headingIds(read(target)).includes(id), `${file} ${link}`);
    }
  }
});

function headingIds(text: string): string[] {
  const titles = Array.from(text.matchAll(/^#+ (.+)$/gm), ([, title]) => title.toLowerCase());
  return titles.map((title) => title.replace(/[^\p{L}\p{N}_ -]/gu, '').replaceAll(' ', '-'));
}
