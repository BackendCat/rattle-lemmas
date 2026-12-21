import { arrow, depthChange } from "./card.ts";

interface Line {
  line: number;
  indent: number;
  text: string;
}

export interface Head {
  name: string;
  statement: string;
  line: number;
  exported: boolean;
  context: string[];
}

export function clean(text: string): string {
  return text.trim().replace(/\s+/g, " ");
}

export function stripComments(body: string): string {
  return body.replace(/\{-[\s\S]*?-\}/g, block => block.replace(/[^\n]/g, " "))
    .replace(/--.*/g, "");
}

export function statementOf(context: string[], pre: string, type: string): string {
  const binders = context.map(mod => mod.match(/^mod(?:ule)? _ (.*) where$/)?.[1]);
  return [...binders, pre, type].filter(Boolean).join(" " + arrow + " ");
}

// AnTT uses the same syntax for definitions and proofs. Use the scan's
// conclusion test and require an equation, excluding generated obligations.
function lemma(type: string): boolean {
  if (/(^|\s)(?:\S*-(?:goal|obligation)|\S*\bGoal[_.]\S*)\b/.test(type)) return false;
  const result = type.split(/\u2192(?![^()]*\))/).at(-1)!.trim();
  if (/^(?:Type|List|Bool|Option|String|Vec|Array|Result|Pair)(?:\s|$)/.test(result) &&
      !/[\u2261\u2262\u2264\u2265<>\u2208\u2194\u2243]/.test(result)) return false;
  if (/^(?:IsProp|IsSet|IsUtf8|Pairwise|Sublist|Nodup|Disjoint|Same|Below|Converges|Deriv|HasDeriv|DerivAt|IsChain|Holds|IsSorted)\b/.test(result)) return true;
  return /[\u2261\u2262\u2264\u2265<>\u2208\u2209\u2194\u22a5\u2243\u2245\u2286\u2223\u223c\u2248\u2260\u227a\u2291\u2227\u2228\u00ac]|\b(?:Path|Perm|IsPrefix|IsSuffix|Mem|All|Any|False|True|Decidable|isProp|isSet)\b/u.test(result);
}

function separator(start: string): number {
  let depth = 0;
  for (let i = 0; i < start.length; i++) {
    depth += depthChange(start[i]);
    if (!depth && start[i] === ":") return i;
    if (!depth && start[i] === "=") break;
  }
  return -1;
}

const declaration = /^((?:(?:opaque|private|abbrev|unfoldable|instance|pub|partial|irreducible)\s+)*)([^\s():{}\u2983\u2984=,;]+)\s*(.*)$/u;

function hasEquation(lines: Line[], i: number, indent: number, name: string): boolean {
  for (; i < lines.length; i++) {
    const row = lines[i];
    if (row.indent < indent) return false;
    if (row.indent === indent && !row.text.startsWith("=") &&
        !row.text.startsWith(name + " ") && !row.text.startsWith("unfolding")) return false;
    if (/=|\babsurd\b/.test(row.text)) return true;
  }
  return false;
}

// Adapted from harvest.mts. Keep line numbers through comment removal and
// track anonymous modules for their implicit parameters, even inside mutual.
export function harvest(source: string): Head[] {
  const lines = source.split("\n").map((s, i) => ({
    line: i + 1, text: s.trim(), indent: s.search(/\S/),
  })).filter(row => row.text);
  const contexts: Line[] = [];
  const heads: Head[] = [];
  for (let i = 0; i < lines.length; i++) {
    const { indent, text, line } = lines[i];
    while (contexts.length && contexts.at(-1)!.indent >= indent) contexts.pop();
    if (/^(?:mutual|where|let)$|^(?:pub )?mod(?:ule)? /.test(text)) {
      let header = text;
      if (/\bmod(?:ule)? /.test(text)) {
        while (lines[i + 1]?.indent > indent && !header.endsWith("where")) {
          header += " " + lines[++i].text;
        }
      }
      contexts.push({ indent, line, text: header });
      continue;
    }
    if (!text.includes(":") && !lines[i + 1]?.text.startsWith(":")) continue;
    const match = declaration.exec(text);
    if (!match || !/^[:({\u2983]|^$/.test(match[3])) continue;
    const [, mods, name] = match;
    if (/^(?:let|in|from|use|data|record)$/.test(name)) continue;
    let start = match[3];
    let j = i + 1;
    while (j < lines.length && (lines[j].indent > indent || lines[j].text === "]")) {
      start += " " + lines[j++].text;
    }
    const colon = separator(start);
    if (colon < 0 || !hasEquation(lines, j, indent, name)) continue;
    const type = clean(start.slice(colon + 1));
    if (!lemma(type)) continue;
    const context = contexts.map(c => c.text);
    const exported = mods.includes("pub") && !context.some(c => c === "where" || c === "let");
    const statement = statementOf(context, clean(start.slice(0, colon)), type);
    heads.push({ name, statement, line, exported, context });
  }
  return heads;
}

// Use the module of each explicit import or local definition for identity.
// In particular, std.List and native.List contain identical-looking types.
export function definitions(source: string, module?: string): Map<string, string> {
  const names = new Map<string, string>();
  const imports = /\bfrom[ \t]+(\S+)[^\n]*? use[ \t]*([^\n]*(?:\n[ \t]+[^\n]*)*)/g;
  for (const [, from, list] of source.matchAll(imports)) {
    for (const item of list.split(",")) {
      const [name, alias = name] = item.trim().replaceAll("\u25cc", "").split(/\s+as\s+/);
      if (alias && !/\s/.test(alias)) names.set(alias, from + "." + name);
    }
  }
  if (module) {
    for (const [, name] of source.matchAll(/^[ \t]*(?:(?:abbrev|unfoldable|pub|opaque|data|record) )+(\S+)[ \t]*:/gm)) {
      names.set(name, module + "." + name);
    }
  }
  return names;
}
