import { join } from 'node:path';
import { type Answer, Kind, type Registry } from '../../cli/catalog/card.mts';
import { readAllCards } from '../../cli/catalog/read-index.mts';
import { readJson, root } from '../../cli/paths.mts';
import { transliterate } from '../../cli/query/spelling.mts';
import { createSubstituteLookup } from '../../cli/search/rank.mts';
import { createQuery } from '../../cli/search/search.mts';
import { permissive } from '../harvest/licence.mts';
import { reviewedAnswers } from '../harvest/review.mts';
import { promoted, readSnapshot, type Snapshot } from '../index/index-ecosystem.mts';

const cards = readAllCards();
const query = createQuery(cards);
// Keep each merged library statement distinct for the historical benchmark.
// The public search groups these goals under one import. Report that rank too.
const baseline = cards.flatMap((card): typeof cards => {
  if (card.kind !== Kind.RATTLE_LEMMAS) return [card];
  const use = card.applications?.find((a) => a.copiedFrom);
  if (!use) return [card];
  const { name, statement, names, fingerprint, copiedFrom } = use;
  return [
    { ...card, applications: [] },
    {
      ...card,
      id: use.id,
      name,
      statement,
      names,
      uses: use.uses,
      fingerprint,
      copiedFrom: copiedFrom!,
      applications: card.applications!.filter((a) => a !== use),
    },
  ];
});
const goals = createQuery(baseline);
const substitute = createSubstituteLookup(baseline);
const current = createSubstituteLookup(cards);
const rows = readSnapshot().filter((row) => row.expected);
if (rows.length !== 123) throw new Error('Expected all 123 covered families');

interface Witness {
  id: string;
  witness: number;
  statement: string;
}

function secondOwners(): Snapshot[] {
  const extra = readJson<Witness[]>(join(root, 'data/holdout.json'));
  if (new Set(extra.map((w) => w.id)).size !== 89 || extra.length !== 89) {
    throw new Error('Expected 89 independent second-owner queries');
  }
  return extra.map(({ id, witness, statement }) => {
    const row = rows.find((r) => r.id === id);
    const source = row?.sources[witness];
    if (
      !row ||
      row.witness === null ||
      !source ||
      !permissive.has(source.licence ?? '') ||
      source.repo.split('/')[0] === row.sources[row.witness].repo.split('/')[0]
    ) {
      throw new Error(`Invalid second witness for ${id}`);
    }
    return { ...row, statement, witness };
  });
}

function rate(n: number, total: number): string {
  return `${n}/${total} (${((100 * n) / total).toFixed(1)}%)`;
}

function score(row: Snapshot) {
  const expected = row.expected!;
  const declaration = cards.find(
    (c) =>
      'path' in c &&
      c.path === expected.path &&
      c.line === expected.line &&
      c.name === expected.name,
  );
  if (!declaration) throw new Error(`Missing upstream target for ${row.id}`);
  const hidden = declaration.kind === Kind.RATTLE_PRIVATE;
  const target = hidden ? substitute(declaration) : declaration;
  if (!target) throw new Error(`Missing checked copy for ${declaration.id}`);
  const input = row.statement
    ? { statement: row.statement }
    : { names: row.names, fingerprint: row.fingerprint };
  const answers = goals(input);
  const rank = answers.findIndex((answer) => answer.id === target.id) + 1;
  const result = hidden
    ? query(input).findIndex((hit) => hit.id === current(declaration)?.id) + 1
    : rank;
  const equivalent = hidden
    ? rank
    : answers.findIndex((answer) => answer.imports?.[0] === target.imports?.[0]) + 1;
  return {
    id: row.id,
    target,
    hidden,
    result,
    rank,
    equivalent,
    first: answers[0]?.id ?? '(no result)',
  };
}

export const measurements: { label: string; first: number; five: number; total: number }[] = [];

function measure(label: string, ranks: number[]) {
  if (ranks.length === 0) throw new Error(`No queries for ${label}`);
  measurements.push({
    label,
    first: ranks.filter((rank) => rank === 1).length,
    five: ranks.filter((rank) => rank > 0 && rank <= 5).length,
    total: ranks.length,
  });
}

function evaluate(label: string, cases: Snapshot[], listMisses = true, grouped?: string) {
  const results = cases.map(score);
  measure(
    label,
    results.map((r) => r.rank),
  );
  if (grouped) {
    measure(
      grouped,
      results.map((r) => r.result),
    );
  }
  const misses = results.filter((r) => !r.target.imports?.[0] || r.rank !== 1);
  console.log(label);
  const copies = results.filter((r) => r.hidden);
  if (copies.length > 0) {
    console.log(
      'Hidden targets with a top-5 checked replacement',
      rate(copies.filter((r) => r.rank).length, copies.length),
    );
  }
  for (const k of [5, 1]) {
    const hits = results.filter((r) => r.rank > 0 && r.rank <= k);
    const imports = results.filter((r) => r.equivalent > 0 && r.equivalent <= k);
    console.log(
      `Top-${k}`,
      'strict',
      rate(hits.length, results.length),
      '| import-equivalent',
      rate(imports.length, results.length),
    );
  }
  if (copies.length > 0) {
    console.log(
      'After grouping examples by import, top 1 and top 5',
      rate(results.filter((r) => r.result === 1).length, results.length),
      rate(results.filter((r) => r.result > 0 && r.result <= 5).length, results.length),
    );
  }
  if (!listMisses) return;
  console.log(`All top-1 import misses (${misses.length}). A dash means outside the top five.`);
  console.log('Family | Target visibility | Target rank | Expected | First answer');
  for (const { id, target, rank, first } of misses) {
    console.log([id, target.kind, rank || '-', target.id, first].join(' | '));
  }
  console.log();
}

const holdout = secondOwners();
const different = holdout.filter((w) => w.statement !== rows.find((r) => r.id === w.id)!.statement);
const original = rows.filter((r) => r.statement !== null);
evaluate(
  'Original statements, separate targets',
  original,
  true,
  'Original statements, grouped imports',
);
evaluate(
  'Original definitions and fingerprint only',
  rows.filter((r) => r.statement === null),
);
evaluate('Second owner, Unicode', holdout);
evaluate(
  'Second owner, ASCII',
  holdout.map((row) => ({ ...row, statement: transliterate(row.statement!) })),
  false,
);
evaluate('Second owner with different text', different, false);

// Applications share their declaration's search result. Report separately
// whether the result selected that specific checked application.
function replay() {
  const targets = [...reviewedAnswers(), ...promoted()];
  const indexed: { goal: Answer | Registry; id: string }[] = [];
  for (const card of cards) {
    if (card.kind === Kind.RATTLE_LEMMAS || card.kind === Kind.TACTIC) {
      indexed.push({ goal: card, id: card.id });
    }
    if ('applications' in card) {
      for (const goal of card.applications ?? []) indexed.push({ goal, id: card.id });
    }
  }
  const ranks = targets.map(({ statement, fingerprint }) => {
    const answers = indexed.filter(({ goal }) => goal.fingerprint === fingerprint);
    if (!statement || answers.length !== 1) {
      throw new Error(`Missing or ambiguous replay goal ${fingerprint}`);
    }
    const [{ goal, id }] = answers;
    if (!goal.checked) throw new Error(`Unchecked replay goal ${id}`);
    const hits = query({ statement });
    return {
      rank: hits.findIndex((hit) => hit.id === id) + 1,
      exact:
        hits.findIndex(
          (hit) => (hit.application ?? hit).fingerprint === fingerprint && hit.id === id,
        ) + 1,
    };
  });
  measure(
    'Replay of reviewed examples and promotions, supplying lemma',
    ranks.map((r) => r.rank),
  );
  measure(
    'Replay, exact goal selected',
    ranks.map((r) => r.exact),
  );
  console.log(`Replay of indexed goals (${ranks.length} reviewed answers and promotions combined)`);
  for (const k of [5, 1]) {
    console.log(
      `Top-${k}`,
      'target card',
      rate(ranks.filter((r) => r.rank && r.rank <= k).length, ranks.length),
      '| exact goal',
      rate(ranks.filter((r) => r.exact && r.exact <= k).length, ranks.length),
    );
  }
}
replay();
