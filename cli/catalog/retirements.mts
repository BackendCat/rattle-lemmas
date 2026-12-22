import { join } from 'node:path';
import { z } from 'zod/v4';
import { root } from '../paths.mts';

export const retirementsPath = join(root, 'data/review-retirements.json');

export const date = z.iso.datetime({ precision: 0 });
export const hash = z.string().regex(/^[a-f0-9]{64}$/);
export const commit = z.string().regex(/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/);
export const repo = z.string().transform(validateRepo);

export function validateRepo(repo: string) {
  if (!/^[\w-]+\/(?!\.+$)[\w.-]+$/.test(repo)) throw new Error('Invalid GitHub repository');
  return repo;
}

export const retirement = z
  .strictObject({
    fingerprint: hash,
    date,
    reason: z.literal('no witnesses found in a complete scan'),
    extractionChange: z.string().trim().min(1).optional(),
    scan: z.strictObject({
      through: date,
      repositoriesSeen: z.int().positive(),
      heads: z.record(repo, commit.nullable()),
    }),
  })
  .refine(({ date, scan }) => {
    const keys = Object.keys(scan.heads);
    return (
      scan.through <= date &&
      keys.length > 0 &&
      keys.length <= scan.repositoriesSeen &&
      keys.every((key) => key === key.toLowerCase())
    );
  }, 'Invalid retirement scan');

export type Retirement = z.infer<typeof retirement>;
// Only maintainers compare dates with the local clock. A reviewed snapshot
// must remain readable on a consumer with a slow or frozen clock.
export const retirementSnapshot = z.array(retirement);
