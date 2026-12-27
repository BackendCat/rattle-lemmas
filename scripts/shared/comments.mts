/**
 * Scans AnTT literals and comments, including nested block comments.
 * @module
 */

const OPENERS = '({[⦃'; // The last one is U+2983
const CLOSERS = ')}]⦄'; // The last one is U+2984

/** Harvest also checks delimiter balance and preserves the width of line comments. */
export function scanSource(body: string, mode: 'harvest' | 'declarations'): string | undefined {
  const tokens = /b?'(?:[^'\\\n]|\\.)'|"(?:[^"\\\n]|\\.)*"|--[^\n]*|\{-|-\}|[(){}[\]⦃⦄]/gu;
  const expectedClosers: string[] = [];
  let source = '';
  let copied = 0;
  for (let match = tokens.exec(body); match; match = tokens.exec(body)) {
    const token = match[0];
    if (token === '{-' || token.startsWith('--')) {
      const end = token === '{-' ? blockCommentEnd(body, tokens.lastIndex) : tokens.lastIndex;
      if (end === undefined) return undefined;

      const comment = body.slice(match.index, end);
      source += body.slice(copied, match.index);
      if (mode === 'harvest' || token === '{-') source += comment.replace(/[^\n]/g, ' ');
      copied = end;
      tokens.lastIndex = end;
      continue;
    }

    if (mode === 'declarations') continue;
    const opener = OPENERS.indexOf(token);
    if (opener >= 0) {
      expectedClosers.push(CLOSERS[opener]);
    } else if (CLOSERS.includes(token) && expectedClosers.pop() !== token) {
      return undefined;
    }
  }
  if (expectedClosers.length > 0) return undefined;

  return source + body.slice(copied);
}

/** Block comments nest. */
function blockCommentEnd(body: string, start: number): number | undefined {
  const delimiters = /\{-|-\}/g;
  delimiters.lastIndex = start;
  let depth = 1;
  while (depth > 0) {
    const delimiter = delimiters.exec(body);
    if (!delimiter) return undefined;
    depth += delimiter[0] === '{-' ? 1 : -1;
  }

  return delimiters.lastIndex;
}
