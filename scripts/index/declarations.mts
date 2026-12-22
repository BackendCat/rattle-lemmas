import { arrow, depthChange, tokens } from '../../cli/query/syntax.mts';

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
  ranges: { line: number; end: number }[];
}

export function clean(text: string): string {
  return text.trim().replace(/\s+/g, ' ');
}

export function stripComments(body: string): string {
  return body
    .replace(/\{-[\s\S]*?-\}/g, (block) => block.replace(/[^\n]/g, ' '))
    .replace(/--.*/g, '');
}

export function statementOf(context: string[], pre: string, type: string): string {
  const binders = context.map((mod) => mod.match(/^mod(?:ule)? _ (.*) where$/)?.[1]);
  return [...binders, pre, type].filter(Boolean).join(` ${arrow} `);
}

// AnTT uses the same syntax for definitions and proofs. Use the scan's
// conclusion test and require an equation, excluding generated obligations.
function lemma(type: string): boolean {
  if (/(^|\s)(?:\S*-(?:goal|obligation)|\S*\bGoal[_.]\S*)\b/.test(type)) return false;
  const result = type
    .split(/\u2192(?![^()]*\))/)
    .at(-1)!
    .trim();
  if (
    /^(?:Type|List|Bool|Option|String|Vec|Array|Result|Pair)(?:\s|$)/.test(result) &&
    !/[\u2261\u2262\u2264\u2265<>\u2208\u2194\u2243]/.test(result)
  ) {
    return false;
  }
  if (
    /^(?:IsProp|IsSet|IsUtf8|Pairwise|Sublist|Nodup|Disjoint|Same|Below|Converges|Deriv|HasDeriv|DerivAt|IsChain|Holds|IsSorted)\b/.test(
      result,
    )
  ) {
    return true;
  }
  return /[\u2261\u2262\u2264\u2265<>\u2208\u2209\u2194\u22a5\u2243\u2245\u2286\u2223\u223c\u2248\u2260\u227a\u2291\u2227\u2228\u00ac]|\b(?:Path|Perm|IsPrefix|IsSuffix|Mem|All|Any|False|True|Decidable|isProp|isSet)\b/u.test(
    result,
  );
}

function separator(start: string): number {
  let depth = 0;
  for (let i = 0; i < start.length; i++) {
    depth += depthChange(start[i]);
    if (!depth && start[i] === ':') return i;
    if (!depth && start[i] === '=') break;
  }
  return -1;
}

const declaration =
  /^((?:(?:opaque|private|abbrev|unfoldable|instance|pub|partial|irreducible)\s+)*)([^\s():{}\u2983\u2984=,;]+)\s*(.*)$/u;

function hasEquation(lines: Line[], i: number, indent: number, name: string): boolean {
  for (; i < lines.length; i++) {
    const row = lines[i];
    if (row.indent < indent) return false;
    if (
      row.indent === indent &&
      !row.text.startsWith('=') &&
      !row.text.startsWith(`${name} `) &&
      !row.text.startsWith('unfolding')
    ) {
      return false;
    }
    if (/=|\babsurd\b/.test(row.text)) return true;
  }
  return false;
}

// Inspect only top-level binders. A parameter's type can itself bind names.
function parameterGroups(header: string) {
  const words = tokens(header);
  const groups = [];
  let depth = 0;
  for (let i = 0; i < words.length; i++) {
    const open = words[i];
    if (!depth && depthChange(open) === 1) {
      let j = i + 1;
      while (j < words.length && words[j] !== ':' && !depthChange(words[j])) j++;
      groups.push({ open, names: words.slice(i + 1, j), typed: words[j] === ':' });
    }
    depth += depthChange(open);
  }
  return groups;
}

// A file's own parameters can span several lines. Exclude child module
// declarations and anonymous sections.
export function moduleParameters(source: string): string {
  const header = /^mod(?:ule)?[ \t]+(?!_\s)\S+\s+([({⦃].*?(?:\n[ \t]+.*?)*?)\s+where[ \t]*$/mu;
  return clean(header.exec(source)?.[1] ?? '');
}

function explicitParameters(header: string): string[] {
  return parameterGroups(header)
    .filter((g) => g.open === '(')
    .flatMap((g) => g.names);
}

export function moduleArgs(parameters: string): string {
  // Let explicit values determine implicit arguments (e.g. OrderLaws O).
  // Without explicit values supply levels, implicits and instances by name.
  const explicit = explicitParameters(parameters);
  if (explicit.length > 0) return ` ${explicit.join(' ')}`;
  return parameterGroups(parameters)
    .flatMap(({ open, names, typed }) => {
      if (!typed) return [` {${names.join(', ')}}`];
      return names.map((n) => ` ${open}${n} = ${n}${open === '{' ? '}' : '⦄'}`);
    })
    .join('');
}

// A re-export can bind a universe independently of the exporting module.
// Keep both levels general, with distinct names in the printed statement.
export const levelBinder = /(^|→ )\{([^{}:=]+)\} (?:→ )?/gu;

export function avoidLevelCapture(statement: string, parameters: string): string {
  const bound = new Set(parameterGroups(parameters).flatMap((g) => g.names));
  const used = new Set([...bound, ...tokens(statement)]);
  const renames = new Map<string, string>();
  for (const [, , group] of statement.matchAll(levelBinder)) {
    for (const level of tokens(group)) {
      if (!bound.has(level)) continue;
      let fresh = `${level}'`;
      while (used.has(fresh)) fresh += "'";
      used.add(fresh);
      renames.set(level, fresh);
    }
  }
  return renames.size > 0
    ? statement.replace(/[^\s(){}⦃⦄,[\]:]+/gu, (w) => renames.get(w) ?? w)
    : statement;
}

interface Scope extends Line {
  end: number;
  args: string[];
  locals: Set<string>;
}

function qualify(text: string, contexts: Scope[]) {
  if (!contexts.some((c) => c.locals.size)) return text;
  // Preserve precedence when a local is itself passed as an argument.
  return text.replace(/([^\s(){}⦃⦄,[\]:]+)( \{[^{}:=]+\})?/gu, (raw, word, levels, offset) => {
    const [base, ...fields] = word.split('.');
    const scope = contexts.findLast((c) => c.locals.has(base));
    if (!scope) return raw;
    const applied = [base + (levels ?? ''), ...scope.args].join(' ');
    if (fields.length > 0) return `(${applied}).${fields.join('.')}`;
    const before = text.slice(0, offset).trimEnd();
    return !before || /[(⦃{,:→≡≤≥≢↔<>]$/u.test(before) ? applied : `(${applied})`;
  });
}

// Keep line numbers through comment removal and
// track anonymous modules for their implicit parameters, even inside mutual.
export function harvest(source: string): Head[] {
  const lines = source
    .split('\n')
    .map((s, i) => ({
      line: i + 1,
      text: s.trim(),
      indent: s.search(/\S/),
    }))
    .filter((row) => row.text);
  const contexts: Scope[] = [];
  const heads: Head[] = [];
  for (let i = 0; i < lines.length; i++) {
    const { indent, text, line } = lines[i];
    while (contexts.length > 0 && contexts.at(-1)!.indent >= indent) contexts.pop();
    if (/^(?:mutual|where|let)$|^(?:pub )?mod(?:ule)? /.test(text)) {
      let header = text;
      if (/\bmod(?:ule)? /.test(text)) {
        while (lines[i + 1]?.indent > indent && !header.endsWith('where')) {
          header += ` ${lines[++i].text}`;
        }
      }
      const args = /^mod(?:ule)? _ /.test(header)
        ? [...(contexts.at(-1)?.args ?? []), ...explicitParameters(header)]
        : (contexts.at(-1)?.args ?? []);
      contexts.push({
        indent,
        line,
        end: lines[i].line,
        text: qualify(header, contexts),
        args,
        locals: new Set(),
      });
      continue;
    }
    if (!text.includes(':') && !lines[i + 1]?.text.startsWith(':')) continue;
    const record = /^(?:pub )?(?:record|data) (\S+)/.exec(text);
    if (record) {
      const section = contexts.findLast((c) => /^mod(?:ule)? _ /.test(c.text));
      if (section?.args.length) section.locals.add(record[1]);
      continue;
    }
    const match = declaration.exec(text);
    if (!match || !/^[:({\u2983]|^$/.test(match[3])) continue;
    const [, mods, name] = match;
    if (/^(?:let|in|from|use|data|record)$/.test(name)) continue;
    let start = match[3];
    let j = i + 1;
    while (j < lines.length && (lines[j].indent > indent || lines[j].text === ']')) {
      start += ` ${lines[j++].text}`;
    }
    const colon = separator(start);
    if (colon < 0) continue;
    const section = contexts.findLast((c) => /^mod(?:ule)? _ /.test(c.text));
    if (section?.args.length && !contexts.some((c) => c.text === 'where' || c.text === 'let')) {
      section.locals.add(name);
    }
    if (!hasEquation(lines, j, indent, name)) continue;
    const type = clean(start.slice(colon + 1));
    if (!lemma(type)) continue;
    const context = contexts.map((c) => c.text);
    const exported = mods.includes('pub') && !context.some((c) => c === 'where' || c === 'let');
    const statement = statementOf(
      context,
      qualify(clean(start.slice(0, colon)), contexts),
      qualify(type, contexts),
    );
    const ranges = contexts
      .filter((c) => /^mod(?:ule)? _ .+ where$/.test(c.text))
      .map(({ line, end }) => ({ line, end }));
    ranges.push({ line, end: lines[j - 1].line });
    heads.push({ name, statement, line, exported, context, ranges });
  }
  return heads;
}

// Use the module of each explicit import or local definition for identity.
// In particular, std.List and native.List contain identical-looking types.
export function definitions(source: string, module?: string): Map<string, string> {
  const names = new Map<string, string>();
  const imports = /\bfrom[ \t]+(\S+)[^\n]*? use[ \t]*([^\n]*(?:\n[ \t]+[^\n]*)*)/g;
  for (const [, from, list] of source.matchAll(imports)) {
    for (const item of list.split(',')) {
      const [name, alias = name] = item
        .trim()
        .replaceAll('\u25cc', '')
        .split(/\s+as\s+/);
      if (alias && !/\s/.test(alias)) names.set(alias, `${from}.${name}`);
    }
  }
  if (module) {
    for (const [, name] of source.matchAll(
      /^[ \t]*(?:(?:abbrev|unfoldable|pub|opaque|data|record) )+(\S+)[ \t]*:/gm,
    )) {
      names.set(name, `${module}.${name}`);
    }
  }
  return names;
}
