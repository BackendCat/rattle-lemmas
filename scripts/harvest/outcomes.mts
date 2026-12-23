/**
 * Combines the queue with the reviews and counts what became of every family.
 * @module
 */

import { FamilyStatus, type Queued } from './candidates.mts';
import type { Snapshot } from './reviewed-families.mts';

export const ReviewKind = { ANSWER: 'answer', PROMOTION: 'promotion' } as const;
export type ReviewKind = (typeof ReviewKind)[keyof typeof ReviewKind];

interface Review {
  status: FamilyStatus;
  kind: ReviewKind;
}

export interface ReviewedFamily {
  row: Queued;
  status: FamilyStatus;
  kind?: ReviewKind;
}

export type Outcomes = Record<FamilyStatus, number>;

/** A review supersedes discovery by fingerprint. Never write it back to the queue. */
export function countOutcomes(queue: Queued[], answers: Queued[], promotions: Snapshot[]) {
  const reviews = new Map<string, Review>();
  for (const { fingerprint, status } of answers) {
    reviews.set(fingerprint, { status, kind: ReviewKind.ANSWER });
  }
  for (const { fingerprint } of promotions) {
    reviews.set(fingerprint, { status: FamilyStatus.REGISTRY, kind: ReviewKind.PROMOTION });
  }
  if (reviews.size !== answers.length + promotions.length) {
    throw new Error('Duplicate reviewed fingerprint');
  }

  const families = queue.map((row): ReviewedFamily => {
    const review = reviews.get(row.fingerprint);
    return { row, status: review?.status ?? row.status, kind: review?.kind };
  });

  const outcomes: Outcomes = {
    [FamilyStatus.TACTIC]: 0,
    [FamilyStatus.UPSTREAM]: 0,
    [FamilyStatus.REGISTRY]: 0,
    [FamilyStatus.LINK_ONLY]: 0,
    [FamilyStatus.NEW]: 0,
    [FamilyStatus.KNOWN]: 0,
  };
  for (const { status } of families) {
    outcomes[status]++;
  }

  return { outcomes, families };
}
