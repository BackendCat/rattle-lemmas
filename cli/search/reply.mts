import type { Lemma } from '../catalog/card.mts';
import { QueryMode } from '../query/plan.mts';
import { type Release, result } from '../show/output.mts';
import { absenceMessage } from './advice.mts';
import { createRanking, type Query, type Sha256 } from './rank.mts';
import { createResolver } from './resolve.mts';

// Rank, resolve and word the reply. Nothing here needs Node, so a browser
// can supply its own hash and aliases.
export function createSearch(
  cards: Lemma[],
  sha256: Sha256,
  release: Release,
  aliases: Record<string, string> = {},
) {
  const rank = createRanking(cards, sha256, aliases);
  const resolve = createResolver(cards);

  return (input: Query) => {
    const { cards, message, absent } = rank(input);
    const results = cards.map((hit) => result(hit, input, resolve(hit)));
    return searchOutput(
      release,
      input,
      results,
      absent ? absenceMessage(absent, results) : message,
    );
  };
}

export function searchOutput(
  { version, rattle }: Release,
  input: Query,
  results: ReturnType<typeof result>[],
  message?: string,
) {
  return { version, rattle, readAs: modeOf(input), results, ...(message && { message }) };
}

function modeOf(input: Query): QueryMode {
  if (input.name) return QueryMode.NAME;
  return input.statement || input.invalid ? QueryMode.GOAL : QueryMode.USES;
}
