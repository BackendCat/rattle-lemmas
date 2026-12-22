import { join } from 'node:path';
import { z } from 'zod/v4';
import { ROOT } from '../paths.mts';

export const RETIREMENTS_PATH = join(ROOT, 'data/review-retirements.json');

export const dateSchema = z.iso.datetime({ precision: 0 });
export const hashSchema = z.string().regex(/^[a-f0-9]{64}$/);
export const commitSchema = z.string().regex(/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/);
export const repoSchema = z.string().transform(validateRepo);

export function validateRepo(repo: string) {
  if (!/^[\w-]+\/(?!\.+$)[\w.-]+$/.test(repo)) throw new Error('Invalid GitHub repository');
  return repo;
}

export const retirementSchema = z
  .strictObject({
    fingerprint: hashSchema,
    date: dateSchema,
    reason: z.literal('no witnesses found in a complete scan'),
    extractionChange: z.string().trim().min(1).optional(),
    scan: z.strictObject({
      through: dateSchema,
      repositoriesSeen: z.int().positive(),
      heads: z.record(repoSchema, commitSchema.nullable()),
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

export type Retirement = z.infer<typeof retirementSchema>;
// Only maintainers compare dates with the local clock. A reviewed snapshot
// must remain readable on a consumer with a slow or frozen clock.
export const retirementsSchema = z.array(retirementSchema);
