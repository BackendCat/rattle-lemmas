/**
 * Finds the goal in whatever the user pasted: a message of the checker, a goal display, a
 * declaration with its proof, or just the statement.
 * @module
 */

import { ARROW, depthChange } from '../catalog/syntax.mts';
import { type GoalQuery, QueryMode } from './query.mts';

/** The checker appends this note, and an explanation, to a goal with other holes. */
const UNFINISHED = '(normal form not shown:';

/**
 * The line drawn above the conclusion, the turnstile in front of it, or both. The escapes are
 * the light and the heavy box-drawing line, which look like dashes.
 */
const CONCLUSION_START = /^(?:[\u2500\u2501-]{3,}\s*)?(?:⊢|$)/;
const RULE_AND_TURNSTILE = /^(?:[\u2500\u2501-]{3,}\s*)?⊢?/;

const PROSE_SIGNS = [
  /^\s*(?:error|warning|TypeMismatch):|\.antt:\d+|`/i,
  /\b(?:was not|could not|cannot|does not|do not|did not|is not)\b/i,
  /\b(?:not found|failed to|unable to)\b/i,
  /^(?:how|why|please|can you|could you|does|not an?|there is) /i,
  /^(?:I (?:need|want|have|am)|this (?:is|does)|the (?:goal|type)) /i,
];

export function readGoal(pasted: string): GoalQuery {
  const quoted = /(?:a term of type|expected type|(?:the )?goal(?: is)?):?\s+`([^`]+)`/i.exec(
    pasted,
  );
  if (quoted) return { mode: QueryMode.GOAL, statement: quoted[1] };

  const text = withoutComments(pasted);
  const lines = text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const start = lines.findIndex((line) => CONCLUSION_START.test(line));
  if (start >= 0) return readDisplay(lines, start);

  if (!text || isProse(text)) return { mode: QueryMode.GOAL, isProse: true };
  return { mode: QueryMode.GOAL, statement: readDeclaration(text) };
}

/** AnTT comments run to the end of the line or nest between braces. */
function withoutComments(text: string) {
  let depth = 0;
  let code = '';
  for (let i = 0; i < text.length; i++) {
    if (!depth && text.startsWith('---', i)) {
      // A longer run of dashes is the rule above a conclusion.
      while (text[i] === '-') {
        code += text[i++];
      }
      i--;
    } else if (text.startsWith('{-', i)) {
      depth++;
      i++;
    } else if (depth && text.startsWith('-}', i)) {
      depth--;
      i++;
      if (!depth) {
        code += ' ';
      }
    } else if (!depth && text.startsWith('--', i)) {
      while (i + 1 < text.length && text[i + 1] !== '\n') {
        i++;
      }
    } else if (!depth) {
      code += text[i];
    }
  }

  return code.trim();
}

/** Use the original type when AnTT prints it after a computed goal. */
function displayType(text: string): string {
  const pattern =
    / \((?:computed(?: from)?: |unfolded: |`[^`]+` (?:computes no further|is stuck on))/;
  const note = pattern.exec(text);
  if (!note) return text;
  const original = ' (computed from: ';
  if (text.startsWith(original, note.index)) {
    const start = note.index + original.length;
    let depth = 1;
    for (let i = start; i < text.length; i++) {
      if (text[i] === '(') {
        depth++;
      }
      if (text[i] === ')') {
        depth--;
      }
      if (depth === 0) return text.slice(start, i);
    }
  }
  return text.slice(0, note.index).trimEnd();
}

/** Reads one hypothesis from each line before `start` and the conclusion from the rest. */
function readDisplay(lines: readonly string[], start: number): GoalQuery {
  const conclusion = readConclusion(lines.slice(start).join(' '));
  const hypotheses = lines.slice(0, start).flatMap((line, i) => {
    const isTitle = /^(?:.*:\d+:\d+: )?goal \?\d* in `/.test(line);
    return isTitle ? [] : [readHypothesis(displayType(line), lines.slice(i + 1).join(' '))];
  });

  const premises = hypotheses.map(({ premise }) => premise);
  const binders = hypotheses.map(({ binder }) => binder);
  const signature = (parts: readonly string[]) => [...parts, conclusion].join(` ${ARROW} `);

  // An unnamed instance often precedes the variables it constrains, so everything up to the
  // last variable can be a parameter. The premises after it stay as they are.
  const variables = hypotheses.findLastIndex(({ isVariable }) => isVariable) + 1;
  const mixed = signature([...binders.slice(0, variables), ...premises.slice(variables)]);
  // A function before a later parameter can itself be a named parameter.
  // Keep that reading first, and still try the anonymous function type.
  const statement = hypotheses
    .slice(0, variables)
    .some(({ isVariable, functionType }) => !isVariable && functionType)
    ? mixed
    : signature(premises);
  const readings = new Set([signature(premises), mixed, signature(binders)]);
  readings.delete(statement);
  return { mode: QueryMode.GOAL, statement, alternatives: [...readings] };
}

interface Hypothesis {
  /** The line as a premise, without its name. */
  readonly premise: string;

  /** The line as a parameter of the lemma. */
  readonly binder: string;

  readonly isVariable: boolean;
  readonly functionType?: boolean;
}

/** A name that occurs again later is a variable. Otherwise only the type matters. */
function readHypothesis(line: string, later: string): Hypothesis {
  const named = /^([^:]+?)\s*:\s*(.+)$/.exec(line);
  if (!named) return { premise: line, binder: line, isVariable: false };

  const [, names, type] = named;
  const laterWords = new Set(later.split(/[\s(){}[\],:.]+/));
  const isVariable =
    names.split(/\s+/).some((name) => laterWords.has(name)) ||
    /^(?:Type|Level|Bool|Nat|List|ℕ)(?:\s|$)/.test(type);
  const binder = `(${line})`;
  // An arrow inside a hypothesis belongs to its type, not to the outer goal.
  let depth = 0;
  const functionType = [...type.replaceAll('->', ARROW)].some((char) => {
    depth += depthChange(char);
    return depth === 0 && char === ARROW;
  });
  const premise = functionType ? `(${type})` : type;
  return { premise: isVariable ? binder : premise, binder, isVariable, functionType };
}

function readConclusion(text: string): string {
  const conclusion = displayType(text.replace(RULE_AND_TURNSTILE, ''));
  if (!conclusion.includes(UNFINISHED)) return conclusion.trim();

  // Such a goal shows a hole applied to its whole context, as in `?0 x y`.
  const [goal] = conclusion.split(UNFINISHED);
  return goal.trim().replace(/\?\d+(?: +[\p{L}_][\p{L}\p{N}_']*)*/gu, '?');
}

function isProse(text: string): boolean {
  const isSentence = /\s/.test(text) && /[.!?]$/.test(text) && !text.endsWith(' ?');
  return isSentence || PROSE_SIGNS.some((sign) => sign.test(text));
}

/** The type of a declaration, or the statement itself, without the proof below it. */
function readDeclaration(text: string): string {
  const declaration = /^([\p{L}_][\p{L}\p{N}_?.'-]*)\s*:(?!:)\s*([\s\S]+)/u.exec(text);
  const [, name, type = text] = declaration ?? [];
  const lines = type.split('\n');
  const proof = lines.findIndex((line, i) => i > 0 && startsProof(line, lines[i - 1], name));
  return proof < 0 ? type : lines.slice(0, proof).join('\n').trim();
}

/** Without the name of a declaration, only a hole after a complete type is a sure sign. */
function startsProof(line: string, previous: string, name: string | undefined): boolean {
  const isEquation = /^\s*\S+.*?\s+=\s+/.test(line);
  if (name) return isEquation && line.trim().split(/\s/)[0] === name;
  return isEquation && /=\s*[_?]/.test(line) && /→|->/.test(previous);
}
