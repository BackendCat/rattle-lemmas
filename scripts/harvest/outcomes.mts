import type { Snapshot } from '../index/index-ecosystem.mts';
import type { Queued } from './candidates.mts';

// A review supersedes discovery by fingerprint. Never write it back to the queue.
export function countOutcomes(rows: Queued[], answers: Queued[], promotions: Snapshot[]) {
  const reviews = new Map<string, { status: Queued['status']; kind: 'answer' | 'promotion' }>();
  for (const { fingerprint, status } of answers) {
    reviews.set(fingerprint, { status, kind: 'answer' });
  }
  for (const { fingerprint } of promotions) {
    reviews.set(fingerprint, { status: 'registry', kind: 'promotion' });
  }
  if (reviews.size !== answers.length + promotions.length) {
    throw new Error('Duplicate reviewed fingerprint');
  }

  const outcomes = { tactic: 0, upstream: 0, registry: 0, 'link-only': 0, new: 0, known: 0 };
  const families = rows.map((row) => {
    const review = reviews.get(row.fingerprint);
    const status = review?.status ?? row.status;
    outcomes[status]++;
    return { row, status, kind: review?.kind };
  });
  return { outcomes, families };
}
