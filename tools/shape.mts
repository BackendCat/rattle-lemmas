import { arrow, depthChange, mentioned, normalize } from "./card.ts";

const equality = "\u2261";
const iff = "\u2194";
const aliases = new Map([["Some", "some"], ["None", "none"], ["zero", "0"]]);

export function shortName(name: string): string {
  const last = name.split(".").at(-1) || name;
  return aliases.get(last) ?? last;
}

function splitAt(words: string[], token: string): string[][] {
  let depth = 0;
  let start = 0;
  const parts: string[][] = [];
  for (const [i, word] of words.entries()) {
    depth += depthChange(word);
    if (depth === 0 && word === token) {
      parts.push(words.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(words.slice(start));
  return parts;
}

// Only strip parentheses enclosing the entire term.
function strip(words: string[]): string[] {
  while (words[0] === "(" && words.at(-1) === ")") {
    let depth = 0;
    if (words.slice(0, -1).some(w => !(depth += depthChange(w)))) break;
    words = words.slice(1, -1);
  }
  return words;
}

function parameter(words: string[]): boolean {
  let start = 0;
  let depth = 0;
  for (const [i, word] of words.entries()) {
    if (depth === 0 && depthChange(word) !== 1) return false;
    depth += depthChange(word);
    if (depth === 0) {
      const group = words.slice(start + 1, i);
      if (!group[0]?.startsWith("$")) return false;
      if (!group.includes(":") && words[start] !== "{") return false;
      start = i + 1;
    }
  }
  return depth === 0;
}

// The scan treats constructor notation and simple successor forms alike.
function canonical(words: string[]): string[] {
  return strip(words).map(shortName).join(" ")
    .replace(/\( suc (\S+) \)/g, "( $1 + 1 )")
    .replace(/\( (\S+) \u2237 \[ \] \)/g, "[ $1 ]")
    .replace(/^Path \( Option \S+ \) \( some (\S+) \) \( some (\S+) \)$/, "some $1 \u2261 some $2")
    .split(" ");
}

function orientations(part: string[]): string[][] {
  const sides = splitAt(part, equality);
  if (sides.length !== 2) return [part];
  const [a, b] = sides.map(strip);
  return [[...a, equality, ...b], [...b, equality, ...a]];
}

// Number variables by first use, independently of binder grouping and order.
function pattern(parts: string[][]): string {
  const variables = new Map<string, number>();
  return parts.map(part => part.map(word => {
    if (!word.startsWith("$")) return word;
    if (!variables.has(word)) variables.set(word, variables.size);
    return "$" + variables.get(word);
  }).join(" ")).join(" " + arrow + " ");
}

function symmetric(parts: string[][]): string {
  let choices: string[][][] = [[]];
  for (const part of parts) {
    const options = choices.length < 16 ? orientations(part) : [part];
    choices = choices.flatMap(prefix => options.map(option => [...prefix, option]));
  }
  return choices.map(pattern).sort()[0];
}

export function describe(statement: string) {
  const words = normalize(statement);
  const parts = splitAt(words, arrow).filter(part => !parameter(part)).map(canonical);
  const conclusion = parts.at(-1) ?? [];
  const directions = splitAt(conclusion, iff);
  const equivalent = directions.length === 2
    ? [symmetric(directions), symmetric(directions.toReversed())] : [];
  return {
    exact: words.join(" "),
    pattern: pattern(parts),
    symmetric: symmetric(parts),
    equivalent,
    names: new Set(mentioned(parts.flat())),
    conclusion: pattern([conclusion]),
  };
}
