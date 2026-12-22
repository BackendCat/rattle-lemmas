// Keep simple words readable. End options before user-supplied operands.
export function shell(...words: string[]) {
  return words.map(word => /^[a-zA-Z0-9_@./:+-]+$/.test(word) ? word :
    "'" + word.replaceAll("'", "'\\''") + "'").join(" ");
}
