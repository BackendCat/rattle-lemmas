/**
 * Finds lemma declarations in AnTT source without the compiler: their names, statements and
 * the lines they occupy.
 * @module
 */

import { ARROW, depthChange, tokens } from '../../cli/catalog/syntax.mts';
import { scanSource } from './comments.mts';

/** A lemma with its complete statement, including the parameters of anonymous modules. */
export interface Head {
  name: string;
  statement: string;

  /** The same with the names of the section as the source has them, without their arguments. */
  written: string;

  line: number;
  exported: boolean;

  /** The headers around the declaration, outermost first. */
  context: string[];

  /** Those of the headers whose parameters the statement repeats. */
  sections: Section[];

  /** The declaration, and the headers whose parameters it receives. */
  ranges: LineRange[];
}

/** An anonymous module with parameters. */
export interface Section {
  binder: string;

  /** The lines that open names of a parameter or set the precedence of its operators. */
  notation: string[];
}

/** Both ends belong to the range. */
export interface LineRange {
  line: number;
  end: number;
}

interface Line {
  line: number;
  indent: number;
  text: string;
}

interface Scope extends Line {
  end: number;

  /** What a local definition receives when it is used outside the scope. */
  args: string[];

  locals: Set<string>;

  /** The lines that open names and set precedences, as far as they were read. */
  notation: string[];
}

/** A name with its type, whether it is a lemma or not. */
interface Declaration {
  name: string;
  modifiers: string;
  binders: string;
  type: string;
  line: number;

  /** The last line of the type. */
  end: number;

  hasEquation: boolean;
}

interface ParameterGroup {
  open: string;
  names: string[];
  typed: boolean;
}

const scopeHeader = /^(?:mutual|where|let)$|^(?:pub )?mod(?:ule)? /;
const anonymousModule = /^mod(?:ule)? _ /;
const sectionBinder = /^mod(?:ule)? _ (.+) where$/;
const recordOrData = /^(?:pub )?(?:record|data) (\S+)/;
const declaration =
  /^((?:(?:opaque|private|abbrev|unfoldable|instance|pub|partial|irreducible)\s+)*)([^\s():{}⦃⦄=,;]+)\s*(.*)$/u;
const otherStatement = /^(?:let|in|from|use|data|record)$/;
const openLine = /^open /;
const fixityLine = /^(infix[lr]? \d+) (.+)$/;

const generatedObligation = /(^|\s)(?:\S*-(?:goal|obligation)|\S*\bGoal[_.]\S*)\b/;
const topLevelArrow = /→(?![^()]*\))/;
const dataType = /^(?:Type|List|Bool|Option|String|Vec|Array|Result|Pair)(?:\s|$)/;
const comparison = /[≡≢≤≥<>∈↔≃]/;
const proofPredicate =
  /^(?:IsProp|IsSet|IsUtf8|Pairwise|Sublist|Nodup|Disjoint|Same|Below|Converges|Deriv|HasDeriv|DerivAt|IsChain|Holds|IsSorted)\b/;

/**
 * A relation, a connective or a predicate that makes a type a proposition. The divides sign
 * U+2223 and the tilde operator U+223C are escaped, because they look like `|` and `~`.
 */
const proposition =
  /[≡≢≤≥<>∈∉↔⊥≃≅⊆\u2223\u223c≈≠≺⊑∧∨¬]|\b(?:Path|Perm|IsPrefix|IsSuffix|Mem|All|Any|False|True|Decidable|isProp|isSet)\b/u;

/**
 * A re-export can bind a universe independently of the exporting module.
 * Keep both levels general, with distinct names in the printed statement.
 */
export const levelBinder = /(^|→ )\{([^{}:=]+)\} (?:→ )?/gu;

/**
 * Keep line numbers through comment removal and
 * track anonymous modules for their implicit parameters, even inside mutual.
 */
export function readHeads(source: string): Head[] {
  const lines = source
    .split('\n')
    .map((text, index) => ({ line: index + 1, text: text.trim(), indent: text.search(/\S/) }))
    .filter((row) => row.text);
  const scopes: Scope[] = [];
  const heads: Head[] = [];

  for (let index = 0; index < lines.length; index++) {
    const { indent, text } = lines[index];
    while (scopes.length > 0 && scopes.at(-1)!.indent >= indent) {
      scopes.pop();
    }

    if (scopeHeader.test(text)) {
      index = openScope(lines, index, scopes);
      continue;
    }

    if (openLine.test(text) || fixityLine.test(text)) {
      scopes.at(-1)?.notation.push(statementAt(lines, index));
      continue;
    }

    // A type starts on the line of its name or on the next one.
    if (!text.includes(':') && !lines[index + 1]?.text.startsWith(':')) continue;

    const typeName = recordOrData.exec(text)?.[1];
    if (typeName) {
      addSectionName(scopes, typeName);
      continue;
    }

    const found = readDeclaration(lines, index);
    if (!found) continue;

    const isLocal = scopes.some((scope) => scope.text === 'where' || scope.text === 'let');
    if (!isLocal) {
      addSectionName(scopes, found.name);
    }
    if (found.hasEquation && isLemma(found.type)) {
      heads.push(headOf(found, scopes, isLocal));
    }
  }

  return heads;
}

/** Returns the index of the last line of the header. */
function openScope(lines: Line[], start: number, scopes: Scope[]): number {
  const { indent, text, line } = lines[start];
  let header = text;
  let last = start;
  if (/\bmod(?:ule)? /.test(text)) {
    while (lines[last + 1]?.indent > indent && !header.endsWith('where')) {
      last++;
      header += ` ${lines[last].text}`;
    }
  }

  const inherited = scopes.at(-1)?.args ?? [];
  const own = anonymousModule.test(header) ? explicitParameters(header) : [];
  scopes.push({
    indent,
    line,
    end: lines[last].line,
    text: qualify(header, scopes),
    args: [...inherited, ...own],
    locals: new Set(),
    notation: [],
  });
  return last;
}

/** An operator that the section itself declares brings its precedence along. */
function notationOf({ notation }: Scope, binder: string): string[] {
  const opened = notation.filter((line) => openLine.test(line));
  const given = [binder, ...opened].join(' ');
  const fixities = notation.flatMap((line) => {
    const [, precedence, operators] = fixityLine.exec(line) ?? [];
    const used = operators?.split(' ').filter((name) => given.includes(name)) ?? [];
    return used.length > 0 ? [[precedence, ...used].join(' ')] : [];
  });
  return [...fixities, ...opened];
}

function statementAt(lines: Line[], start: number): string {
  let end = start + 1;
  while (lines[end]?.indent > lines[start].indent) {
    end++;
  }
  return clean(
    lines
      .slice(start, end)
      .map((row) => row.text)
      .join(' '),
  );
}

/** Later statements of the section use the name without the section's arguments. */
function addSectionName(scopes: Scope[], name: string) {
  const section = scopes.findLast((scope) => anonymousModule.test(scope.text));
  if (section?.args.length) {
    section.locals.add(name);
  }
}

function readDeclaration(lines: Line[], index: number): Declaration | undefined {
  const { indent, text, line } = lines[index];
  const match = declaration.exec(text);
  if (!match || !/^[:({⦃]|^$/.test(match[3])) return undefined;
  const [, modifiers, name, start] = match;
  if (otherStatement.test(name)) return undefined;

  let next = index + 1;
  while (next < lines.length && (lines[next].indent > indent || lines[next].text === ']')) {
    next++;
  }
  const signature = [start, ...lines.slice(index + 1, next).map((row) => row.text)].join(' ');
  const colon = separator(signature);
  if (colon < 0) return undefined;

  return {
    name,
    modifiers,
    binders: clean(signature.slice(0, colon)),
    type: clean(signature.slice(colon + 1)),
    line,
    end: lines[next - 1].line,
    hasEquation: hasEquation(lines, next, indent, name),
  };
}

function headOf(found: Declaration, scopes: Scope[], isLocal: boolean): Head {
  const { name, modifiers, binders, type, line, end } = found;
  const context = scopes.map((scope) => scope.text);
  const parameterised = scopes.filter((scope) => sectionBinder.test(scope.text));
  return {
    name,
    statement: statementOf(context, qualify(binders, scopes), qualify(type, scopes)),
    written: statementOf(context, binders, type),
    line,
    exported: modifiers.includes('pub') && !isLocal,
    context,
    sections: scopes.flatMap((scope) => {
      const binder = sectionBinder.exec(scope.text)?.[1];
      return binder ? [{ binder, notation: notationOf(scope, binder) }] : [];
    }),
    ranges: [
      ...parameterised.map((scope) => ({ line: scope.line, end: scope.end })),
      { line, end },
    ],
  };
}

/**
 * Use the module of each explicit import or local definition for identity.
 * In particular, std.List and native.List contain identical-looking types.
 */
export function definitions(source: string, module?: string): Map<string, string> {
  const names = new Map<string, string>();
  const imports = /\bfrom[ \t]+(\S+)[^\n]*? use[ \t]*([^\n]*(?:\n[ \t]+[^\n]*)*)/g;
  for (const [, from, list] of source.matchAll(imports)) {
    for (const item of list.split(',')) {
      const [name, alias = name] = plainName(item.trim()).split(/\s+as\s+/);
      if (alias && !/\s/.test(alias)) {
        names.set(alias, `${from}.${name}`);
      }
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

/** AnTT marks the argument positions of an operator with dotted circles. The index omits them. */
export function plainName(name: string): string {
  return name.replaceAll('◌', '');
}

/** The name that an entry such as `name as alias` brings into scope. */
export function publicName(entry: string): string {
  return (
    entry
      .trim()
      .split(/\s+as\s+/)
      .at(-1) ?? entry
  );
}

export function clean(text: string): string {
  return text.trim().replace(/\s+/g, ' ');
}

export function stripComments(body: string): string {
  const source = scanSource(body, 'declarations');
  if (source === undefined) throw new SyntaxError('Unterminated AnTT block comment');
  return source;
}

export function statementOf(context: string[], pre: string, type: string): string {
  const binders = context.map((header) => sectionBinder.exec(header)?.[1]);
  return [...binders, pre, type].filter(Boolean).join(` ${ARROW} `);
}

/**
 * A file's own parameters can span several lines. Exclude child module
 * declarations and anonymous sections.
 */
export function moduleParameters(source: string): string {
  const header = /^mod(?:ule)?[ \t]+(?!_\s)\S+\s+([({⦃].*?(?:\n[ \t]+.*?)*?)\s+where[ \t]*$/mu;
  return clean(header.exec(source)?.[1] ?? '');
}

export function moduleArgs(parameters: string): string {
  // Let explicit values determine implicit arguments (e.g. OrderLaws O).
  // Without explicit values supply levels, implicits and instances by name.
  const explicit = explicitParameters(parameters);
  if (explicit.length > 0) return ` ${explicit.join(' ')}`;

  return parameterGroups(parameters)
    .flatMap(({ open, names, typed }) => {
      if (!typed) return [` {${names.join(', ')}}`];
      const close = open === '{' ? '}' : '⦄';
      return names.map((name) => ` ${open}${name} = ${name}${close}`);
    })
    .join('');
}

export function avoidLevelCapture(statement: string, parameters: string): string {
  const bound = new Set(parameterGroups(parameters).flatMap((group) => group.names));
  const used = new Set([...bound, ...tokens(statement)]);
  const renames = new Map<string, string>();
  for (const [, , group] of statement.matchAll(levelBinder)) {
    for (const level of tokens(group)) {
      if (!bound.has(level)) continue;
      let fresh = `${level}'`;
      while (used.has(fresh)) {
        fresh += "'";
      }
      used.add(fresh);
      renames.set(level, fresh);
    }
  }

  return renames.size > 0
    ? statement.replace(/[^\s(){}⦃⦄,[\]:]+/gu, (word) => renames.get(word) ?? word)
    : statement;
}

function explicitParameters(header: string): string[] {
  return parameterGroups(header)
    .filter((group) => group.open === '(')
    .flatMap((group) => group.names);
}

/** Inspect only top-level binders. A parameter's type can itself bind names. */
function parameterGroups(header: string): ParameterGroup[] {
  const words = tokens(header);
  const groups: ParameterGroup[] = [];
  let depth = 0;
  for (const [index, word] of words.entries()) {
    if (!depth && depthChange(word) === 1) {
      let end = index + 1;
      while (end < words.length && words[end] !== ':' && !depthChange(words[end])) {
        end++;
      }
      groups.push({ open: word, names: words.slice(index + 1, end), typed: words[end] === ':' });
    }
    depth += depthChange(word);
  }

  return groups;
}

function qualify(text: string, scopes: Scope[]) {
  if (!scopes.some((scope) => scope.locals.size)) return text;

  // Preserve precedence when a local is itself passed as an argument.
  const reference = /([^\s(){}⦃⦄,[\]:]+)( \{[^{}:=]+\})?/gu;
  return text.replace(reference, (raw, word, levels, offset) => {
    const [base, ...fields] = word.split('.');
    const owner = scopes.findLast((scope) => scope.locals.has(base));
    if (!owner) return raw;

    const applied = [base + (levels ?? ''), ...owner.args].join(' ');
    if (fields.length > 0) return `(${applied}).${fields.join('.')}`;

    const before = text.slice(0, offset).trimEnd();
    const standsAlone = !before || /[(⦃{,:→≡≤≥≢↔<>]$/u.test(before);
    return standsAlone ? applied : `(${applied})`;
  });
}

/**
 * AnTT uses the same syntax for definitions and proofs. Use the scan's
 * conclusion test and require an equation, excluding generated obligations.
 */
function isLemma(type: string): boolean {
  if (generatedObligation.test(type)) return false;

  const conclusion = type.split(topLevelArrow).at(-1)!.trim();
  if (dataType.test(conclusion) && !comparison.test(conclusion)) return false;
  return proofPredicate.test(conclusion) || proposition.test(conclusion);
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

function hasEquation(lines: Line[], start: number, indent: number, name: string): boolean {
  for (const row of lines.slice(start)) {
    if (row.indent < indent) {
      return false;
    }
    if (
      row.indent === indent &&
      !row.text.startsWith('=') &&
      !row.text.startsWith(`${name} `) &&
      !row.text.startsWith('unfolding')
    ) {
      return false;
    }
    if (/=|\babsurd\b/.test(row.text)) {
      return true;
    }
  }

  return false;
}
