/**
 * Harvested proofs that are no longer offered, because a complete scan of GitHub no longer
 * found anyone who proves the statement.
 * @module
 */

import { join } from 'node:path';
import { z } from 'zod/v4';
import { ROOT } from '../paths.mts';

export const RETIREMENTS_PATH = join(ROOT, 'data/harvest/retirements.json');

export const dateSchema = z.iso.datetime({ precision: 0 });
export const hashSchema = z.string().regex(/^[a-f0-9]{64}$/);
export const commitSchema = z.string().regex(/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/);
export const repoSchema = z.string().transform(validateRepo);

export const retirementSchema = z
  .strictObject({
    fingerprint: hashSchema,
    date: dateSchema,
    reason: z.literal('no witnesses found in a complete scan'),
    extractionChange: z.string().trim().min(1).optional(),
    scan: z.strictObject({
      through: dateSchema,
      repositoriesSeen: z.int().positive(),

      /** The commit scanned in each repository that used to have the proof, if it still exists. */
      heads: z.record(repoSchema, commitSchema.nullable()),
    }),
  })
  .refine(({ date, scan }) => {
    const repos = Object.keys(scan.heads);
    const isPlausible = repos.length > 0 && repos.length <= scan.repositoriesSeen;
    return scan.through <= date && isPlausible && repos.every(isLowerCase);
  }, 'Invalid retirement scan');

export type Retirement = z.infer<typeof retirementSchema>;

/**
 * Dates are not compared with the clock here, because a reviewed file has to stay readable
 * where the clock is slow or frozen. Maintenance does compare them.
 */
export const retirementsSchema = z.array(retirementSchema);

export function validateRepo(repo: string): string {
  if (!/^[\w-]+\/(?!\.+$)[\w.-]+$/.test(repo)) {
    throw new Error('Invalid GitHub repository');
  }
  return repo;
}

function isLowerCase(text: string): boolean {
  return text === text.toLowerCase();
}
