/**
 * Commands that users can copy from the output into a shell.
 * @module
 */

/** Quotes only what needs it, so that the usual commands stay readable. */
export function shell(...words: string[]): string {
  return words.map(quote).join(' ');
}

/** A command of this package. Put `--` before an id or a query, which can start with a dash. */
export function followUp(...args: string[]): string {
  return shell('npx', '-y', 'rattle-lemmas', ...args);
}

function quote(word: string): string {
  if (/^[a-zA-Z0-9_@./:+-]+$/.test(word)) return word;
  return `'${word.replaceAll("'", "'\\''")}'`;
}
