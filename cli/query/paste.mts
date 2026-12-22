import { arrow } from './syntax.mts';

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

function display(text: string) {
  const rule = /^(?:[\u2500\u2501-]{3,}\s*)?(?:\u22a2|$)/;
  const lines = text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const index = lines.findIndex((line) => rule.test(line));
  if (index < 0) return;
  const conclusion = lines
    .slice(index)
    .join(' ')
    .replace(/^(?:[\u2500\u2501-]{3,}\s*)?\u22a2?/, '');
  // The checker applies a meta to its local context, then explains the hole.
  const goal = conclusion.includes('(normal form not shown:')
    ? conclusion
        .split('(normal form not shown:')[0]
        .trim()
        .replace(/\?\d+(?: +[\p{L}_][\p{L}\p{N}_']*)*/gu, '?')
    : conclusion.trim();
  const parts = [];
  const binders = [];
  let lastBinder = 0;
  for (const [i, line] of lines.slice(0, index).entries()) {
    if (/^(?:.*:\d+:\d+: )?goal \?\d* in `/.test(line)) continue;
    const hypothesis = /^([^:]+?)\s*:\s*(.+)$/.exec(line);
    if (!hypothesis) {
      parts.push(line);
      binders.push(line);
      continue;
    }
    const [, names, type] = hypothesis;
    const later = lines
      .slice(i + 1)
      .join(' ')
      .split(/[\s(){}[\],:.]+/);
    const binder =
      names.split(/\s+/).some((name) => later.includes(name)) ||
      /^(?:Type|Level|Bool|Nat|List|\u2115)(?:\s|$)/.test(type);
    const group = `(${line})`;
    parts.push(binder ? group : type);
    if (binder) lastBinder = parts.length;
    binders.push(group);
  }
  const signature = (context: string[]) => [...context, goal].join(` ${arrow} `);
  const statement = signature(parts);
  // An unnamed instance often precedes the variables it constrains.
  // Leave the trailing premises intact when trying that interpretation.
  const mixed = signature([...binders.slice(0, lastBinder), ...parts.slice(lastBinder)]);
  const parameters = [...new Set([mixed, signature(binders)])].filter((s) => s !== statement);
  return parameters.length > 0 ? { statement, parameters } : { statement };
}

function prose(text: string) {
  if (/^\s*(error|warning|TypeMismatch):|\.antt:\d+|`/i.test(text)) return true;
  if (
    /\b(?:was not|could not|cannot|does not|do not|did not|is not|not found|failed to|unable to)\b/i.test(
      text,
    )
  ) {
    return true;
  }
  if (
    /^(?:how |why |please |can you |not (?:a|an) |I (?:need|want|have|am) |this (?:is|does) |there is |the (?:goal|type) |could you |does )/i.test(
      text,
    )
  ) {
    return true;
  }
  return /[.!?]$/.test(text) && /\s/.test(text) && !text.endsWith(' ?');
}

export function pastedGoal(raw: string) {
  const diagnostic = /(?:a term of type|expected type|(?:the )?goal(?: is)?):?\s+`([^`]+)`/i.exec(
    raw,
  );
  if (diagnostic) return { statement: diagnostic[1] };
  const text = uncomment(raw);
  const shown = display(text);
  if (shown) return shown;
  if (!text || prose(text)) return null;
  const declaration = /^([\p{L}_][\p{L}\p{N}_?.'-]*)\s*:(?!:)\s*([\s\S]+)/u.exec(text);
  const lines = (declaration?.[2] ?? text).split('\n');
  const body = lines.findIndex(
    (line, i) =>
      i > 0 &&
      /^\s*\S+.*?\s+=\s+/.test(line) &&
      (declaration
        ? line.trim().split(/\s/)[0] === declaration[1]
        : /(?:\u2192|->)/.test(lines[i - 1]) && /=\s*[_?]/.test(line)),
  );
  return {
    statement: body > 0 ? lines.slice(0, body).join('\n').trim() : (declaration?.[2] ?? text),
  };
}
