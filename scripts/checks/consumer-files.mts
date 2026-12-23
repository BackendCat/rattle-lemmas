/**
 * Writes the AnTT files that use one public lemma from outside its module: the file that users
 * paste, and the file with which the audit checks the printed statement.
 * @module
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Kind, type Upstream } from '../../cli/catalog/card.mts';
import { CHECKOUT } from '../../cli/paths.mts';
import { ARROW, tokens } from '../../cli/query/syntax.mts';
import {
  levelBinder,
  moduleArgs,
  plainName,
  publicName,
  stripComments,
} from '../index/declarations.mts';

/** Marks the place of an operand in the name of an operator. */
const OPERAND = '\u25cc';
const LIST_NAMES = ['[]', `${OPERAND}\u2237${OPERAND}`];
const NORM = '\u2225';
const SQUARED = '\u2082';

/** The name that the audit file gives to the statement it checks. */
export const PROBE = 'probe';

/** The imports of a lemma under a header that repeats the parameters of its module. */
export function importFile(card: Upstream, parameters: string): string {
  if (card.kind !== Kind.RATTLE) throw new Error(`Missing import for ${card.id}`);

  const source = stripComments(readSource(card));
  const words = withNamespaces(tokens(parameters));
  const isNeeded = (name: string) => isWritten(name, words);
  const toPublic = (module: string) => publicModule(module, routeOf(card.imports));
  const context = [...fromLines(source, isNeeded, toPublic), ...useLines(source, words)];

  return [
    ...context.filter((line) => !takesArguments(line)),
    `mod Consumer ${parameters} where`,
    ...card.imports,
    ...context.filter(takesArguments),
  ].join('\n');
}

/** A module that states the printed type again and proves it with just the public name. */
export function aliasFile(card: Upstream, parameters: string, name: string): string {
  if (card.kind !== Kind.RATTLE) throw new Error(`Missing import for ${card.id}`);

  // In native.Nat a comma follows the subtraction name ending in "--".
  const protectedSource = readSource(card).replaceAll('--,', '\u0000,');
  const source = stripComments(protectedSource).replaceAll('\u0000', '--');
  const route = routeOf(card.imports);

  // Restore public notation (including projections opened on a module
  // argument such as F.field) and only the support names we need.
  const opened = source.match(/^open .*(?:\n[ \t]+.+)*/gm) ?? [];
  const words = withNamespaces(tokens([parameters, card.statement, ...opened].join(' ')));
  for (const word of card.statement.split(/[\s(){}:,]+/)) words.add(word);

  const isNeeded = (name: string) => isWritten(name, words) || isImplied(name, words);
  const toPublic = (module: string) => publicSupport(module, route);
  const context = [...fromLines(source, isNeeded, toPublic), ...useLines(source, words)];
  const siblings = new Set(siblingNames(card, source).filter(isNeeded));
  const section = sectionOf(card, source);

  return [
    ...context.filter((line) => !takesArguments(line)),
    `mod ${name} ${section?.binder ?? parameters} where`,
    card.imports[0],
    ...context.filter(takesArguments),
    ...[...siblings].map((sibling) => `from ${siblingRoute(sibling, route)} use ${sibling}`),
    ...fixityLines(source, opened),
    ...opened,
    ...(section ? [section.open] : []),
    probe(card.statement, card.publicRoute.name, section),
  ].join('\n');
}

function readSource(card: Upstream): string {
  return readFileSync(join(CHECKOUT, card.path), 'utf8');
}

/** The words, and for qualified ones also the namespace before the first dot. */
function withNamespaces(words: string[]): Set<string> {
  return new Set(words.flatMap((word) => [word, word.split('.')[0]]));
}

/** The module in the first import of a card, with its arguments. */
function routeOf([first]: string[]): string {
  return first.slice('from '.length).split(' use ')[0];
}

function isWritten(name: string, words: Set<string>): boolean {
  if (words.has(name) || words.has(plainName(name))) return true;
  return LIST_NAMES.includes(name) && words.has('[');
}

/** Notation and instances that a statement can rest on without spelling their names. */
function isImplied(name: string, words: Set<string>): boolean {
  if (name.startsWith('the_') || /^[\u211a\u211d]_(archimedean|complete|field)$/.test(name)) {
    return true;
  }
  return name === `${NORM}${OPERAND}${NORM}${SQUARED}` && words.has(NORM + SQUARED);
}

function fromLines(
  source: string,
  isNeeded: (name: string) => boolean,
  toPublic: (module: string) => string,
): string[] {
  const lines: string[] = [];
  const imports = /^(?:(?:unfoldable|abbrev|pub) )*from (.+?) use[ \t]*(.*(?:\n[ \t]+.+)*)/gm;
  for (const [, module, imported] of source.matchAll(imports)) {
    const entries = imported.split(',').map((entry) => entry.trim());
    const needed = entries.filter((entry) => isNeeded(publicName(entry)));
    if (needed.length > 0) lines.push(`from ${toPublic(module)} use ${needed.join(', ')}`);
  }
  return lines;
}

// Private List, Quot and Indexed helpers have public re-exports.
function publicModule(module: string, route: string): string {
  if (module.startsWith('std.M.Indexed.')) return route;
  if (module.startsWith('std.List.')) return 'std.List';
  return module.replace(/^std\.Quot\.Defs/, 'std.Quot');
}

// The audit also needs support that importFile leaves as the source has it,
// because a change there would change the printed files.
function publicSupport(module: string, route: string): string {
  if (/^native\.(Int|Rat)\.(?!Frac$|Dec$)/.test(module)) {
    return module.split('.').slice(0, 2).join('.');
  }
  if (module.startsWith('std.WellFounded.')) return 'std.WellFounded';
  return publicModule(module, route);
}

function useLines(source: string, words: Set<string>): string[] {
  const lines: string[] = [];
  for (const [, module, args = '', alias] of source.matchAll(
    /^(?:pub )?use (\S+)( (?!as ).*?)?(?: as (\S+))?$/gm,
  )) {
    const namespace = `${alias ?? module.split('.').at(-1)}.`;
    if (![...words].some((word) => word.startsWith(namespace))) continue;

    const target = module
      .replace(/^std\.List\.(Defs|Base|Membership)$/, 'std.List')
      .replace(/^native\.Rat\.Defs$/, 'native.Rat')
      .replace(/^std\.WellFounded\.Defs\./, 'std.WellFounded.');
    const rename = alias ?? (module === 'std.List.Membership' ? 'Membership' : undefined);
    lines.push(`use ${target}${args}${rename ? ` as ${rename}` : ''}`);
  }
  return lines;
}

/** Arguments can mention the parameters of the header, so such a line goes below it. */
function takesArguments(line: string): boolean {
  return !/^(?:from \S+ use |use \S+(?: as \S+)?$)/.test(line);
}

/** Public names of the module of a card, which the statement can use without an import. */
function siblingNames(card: Upstream, source: string): string[] {
  const names = card.module === 'std.Quot.Defs' ? ['mk'] : [];

  // Fields belong to their record and are not standalone imports.
  const topLevel = source.replace(
    /^([ \t]*)pub record .*(?:\n\1[ \t]+.*)*/gm,
    (record) => record.split('\n')[0],
  );
  for (const [, name] of topLevel.matchAll(
    /^[ \t]*(?:(?:abbrev|unfoldable|opaque|instance) )*pub (?:data |record )?(\S+)\s*[:{(]/gm,
  )) {
    if (name !== card.name) names.push(name);
  }
  for (const [data] of source.matchAll(/^pub data .*(?:\n[ \t]+.+)*/gm)) {
    for (const [, constructors] of data.matchAll(/^[ \t]+([^:\n]+) :/gm)) {
      names.push(...constructors.split(/\s+/));
    }
  }
  return names;
}

function siblingRoute(name: string, route: string): string {
  const isReexported = ['Perm', 'Subperm', 'IsChain'].includes(name);
  return route.startsWith('std.List.') && isReexported ? 'std.List' : route;
}

/** The precedence of each operator that the opened notation uses. */
function fixityLines(source: string, opened: string[]): string[] {
  const lines: string[] = [];
  for (const line of source.match(/^infix[lr]? .+/gm) ?? []) {
    const [keyword, precedence, ...operators] = line.split(' ');
    const used = operators.filter((operator) => opened.some((open) => open.includes(operator)));
    if (used.length > 0) lines.push([keyword, precedence, ...used].join(' '));
  }
  return lines;
}

interface Section {
  binder: string;
  open: string;
}

// These projections are opened on an explicit argument of an anonymous
// section. Quantify that argument on the consumer and apply it on the RHS.
function sectionOf(card: Upstream, source: string): Section | undefined {
  if (!/^native\.(Int|Rat)\.Universal$/.test(card.module)) return;

  const header = /^mod _ (.+(?:\n +.+)*) where\n {2}(open \S+ use .+)$/m.exec(source);
  if (!header) return;

  const binder = header[1].replace(/\s+/g, ' ');
  return card.statement.startsWith(`${binder} ${ARROW} `) ? { binder, open: header[2] } : undefined;
}

function probe(statement: string, proof: string, section: Section | undefined): string {
  const text = section ? aliasIn(section, statement, PROBE, proof) : alias(statement, PROBE, proof);
  // A type of the form "unfold f in T" is equal to T only where the body unfolds f too.
  return text.replace(/(: unfold (\S+) in .*\n)/, '$1unfolding $2\n');
}

/** An alias to append to the defining file, where the notation of a section has ended. */
export function appendedAlias(card: Upstream, source: string, name: string): string {
  const section = sectionOf(card, source);
  if (!section) return alias(card.statement, name, card.name);

  const { binder, open } = section;
  const body = `${open}\n${aliasIn(section, card.statement, name, card.name)}`;
  return `mod _ ${binder} where\n${body.replace(/^(?=.)/gm, '  ')}`;
}

/** An alias below the binder of a section, which its statement then does not repeat. */
function aliasIn({ binder }: Section, statement: string, name: string, proof: string): string {
  const type = statement.slice(`${binder} ${ARROW} `.length);
  return alias(type, name, proof + moduleArgs(binder));
}

// Universe parameters on declarations go before the colon in AnTT.
export function alias(statement: string, name: string, proof: string): string {
  const levels: string[] = [];
  const type = statement.replace(levelBinder, (_, prefix, level) => {
    levels.push(level);
    return prefix;
  });
  const parameters = levels.length > 0 ? ` {${levels.join(' ')}}` : '';
  return `${name}${parameters} : ${type}\n${name} = ${proof}\n`;
}
