import { arrow } from './syntax.mts';

const rule = '[\\u2500\\u2501-]{3,}';
const turnstile = '\\u22a2';
const unfinishedNote = '(normal form not shown:';

// The goal inside whatever was pasted: a checker message, a goal display,
// a declaration or just the statement. Null means that it reads as prose.
export function pastedGoal(raw: string) {
  const quoted = /(?:a term of type|expected type|(?:the )?goal(?: is)?):?\s+`([^`]+)`/i.exec(raw);
  if (quoted) return { statement: quoted[1] };

  const text = uncomment(raw);
  const shown = goalDisplay(text);
  if (shown) return shown;
  if (!text || isProse(text)) return null;
  return { statement: withoutBody(text) };
}

function uncomment(text: string) {
  let depth = 0;
  let result = '';
  for (let i = 0; i < text.length; i++) {
    if (!depth && text.startsWith('---', i)) {
      while (text[i] === '-') result += text[i++];
      i--;
    } else if (text.startsWith('{-', i)) {
      depth++;
      i++;
    } else if (depth && text.startsWith('-}', i)) {
      depth--;
      i++;
      if (!depth) result += ' ';
    } else if (!depth && text.startsWith('--', i)) {
      while (i + 1 < text.length && text[i + 1] !== '\n') i++;
    } else if (!depth) {
      result += text[i];
    }
  }
  return result.trim();
}

// Hypotheses line by line, a rule or turnstile, then the conclusion.
function goalDisplay(text: string) {
  const lines = text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const start = lines.findIndex((line) =>
    new RegExp(`^(?:${rule}\\s*)?(?:${turnstile}|$)`).test(line),
  );
  if (start < 0) return;

  const { premises, binders, lastBinder } = readContext(lines.slice(0, start), lines);
  const goal = readConclusion(lines.slice(start).join(' '));
  const signature = (context: string[]) => [...context, goal].join(` ${arrow} `);
  const statement = signature(premises);

  // An unnamed instance often precedes the variables it constrains.
  // Leave the trailing premises intact when trying that interpretation.
  const mixed = signature([...binders.slice(0, lastBinder), ...premises.slice(lastBinder)]);
  const parameters = [...new Set([mixed, signature(binders)])].filter((s) => s !== statement);
  return parameters.length > 0 ? { statement, parameters } : { statement };
}

// A named hypothesis binds a variable when a later line mentions it.
// Otherwise it is a premise and only its type matters.
function readContext(context: string[], lines: string[]) {
  const premises: string[] = [];
  const binders: string[] = [];
  let lastBinder = 0;

  for (const [i, line] of context.entries()) {
    if (/^(?:.*:\d+:\d+: )?goal \?\d* in `/.test(line)) continue;
    const hypothesis = /^([^:]+?)\s*:\s*(.+)$/.exec(line);
    if (!hypothesis) {
      premises.push(line);
      binders.push(line);
      continue;
    }

    const [, names, type] = hypothesis;
    const later = lines
      .slice(i + 1)
      .join(' ')
      .split(/[\s(){}[\],:.]+/);
    const isBinder =
      names.split(/\s+/).some((name) => later.includes(name)) ||
      /^(?:Type|Level|Bool|Nat|List|\u2115)(?:\s|$)/.test(type);
    premises.push(isBinder ? `(${line})` : type);
    binders.push(`(${line})`);
    if (isBinder) lastBinder = premises.length;
  }

  return { premises, binders, lastBinder };
}

function readConclusion(text: string) {
  const conclusion = text.replace(new RegExp(`^(?:${rule}\\s*)?${turnstile}?`), '');
  if (!conclusion.includes(unfinishedNote)) return conclusion.trim();
  // The checker applies a meta to its local context, then explains the hole.
  const [goal] = conclusion.split(unfinishedNote);
  return goal.trim().replace(/\?\d+(?: +[\p{L}_][\p{L}\p{N}_']*)*/gu, '?');
}

const proseSigns = [
  /^\s*(error|warning|TypeMismatch):|\.antt:\d+|`/i,
  /\b(?:was not|could not|cannot|does not|do not|did not|is not|not found|failed to|unable to)\b/i,
  /^(?:how|why|please|can you|could you|does|there is|not an?|this (?:is|does)|the (?:goal|type)) /i,
  /^I (?:need|want|have|am) /i,
];

function isProse(text: string) {
  if (proseSigns.some((sign) => sign.test(text))) return true;
  return /[.!?]$/.test(text) && /\s/.test(text) && !text.endsWith(' ?');
}

// The type of a pasted declaration, or the bare statement, up to the proof.
function withoutBody(text: string) {
  const declaration = /^([\p{L}_][\p{L}\p{N}_?.'-]*)\s*:(?!:)\s*([\s\S]+)/u.exec(text);
  const statement = declaration?.[2] ?? text;
  const lines = statement.split('\n');
  const body = lines.findIndex((line, i) => {
    if (i === 0 || !/^\s*\S+.*?\s+=\s+/.test(line)) return false;
    if (declaration) return line.trim().split(/\s/)[0] === declaration[1];
    return /(?:\u2192|->)/.test(lines[i - 1]) && /=\s*[_?]/.test(line);
  });
  return body > 0 ? lines.slice(0, body).join('\n').trim() : statement;
}
