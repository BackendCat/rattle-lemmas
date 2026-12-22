import { z } from 'zod/v4';
import { commit, hash, repo, retirement } from '../../cli/catalog/retirements.mts';

export const path = z
  .string()
  .endsWith('.antt')
  .refine(
    (s) =>
      !s.includes('\0') && !s.split('/').some((part) => !part || part === '.' || part === '..'),
  );
export const source = z.strictObject({
  repo,
  commit,
  path,
  line: z.int().positive(),
  licence: z.enum(['MIT', 'Apache-2.0', 'custom']).nullable(),
});

export const reviewEvidence = z.array(
  z.strictObject({
    fingerprint: hash,
    source,
    proofSha256: hash,
    normalizedLength: z.int().positive(),
  }),
);

export const retirements = z.array(
  retirement.refine(({ date }) => Date.parse(date) <= Date.now(), 'Future retirement date'),
);
