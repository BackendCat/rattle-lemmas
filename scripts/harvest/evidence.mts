import { z } from 'zod/v4';
import { Licence } from '../../cli/catalog/card.mts';
import {
  commitSchema,
  hashSchema,
  repoSchema,
  retirementSchema,
} from '../../cli/catalog/retirements.mts';

export const pathSchema = z
  .string()
  .endsWith('.antt')
  .refine(
    (s) =>
      !s.includes('\0') && !s.split('/').some((part) => !part || part === '.' || part === '..'),
  );
export const sourceSchema = z.strictObject({
  repo: repoSchema,
  commit: commitSchema,
  path: pathSchema,
  line: z.int().positive(),
  licence: z.enum(Licence).nullable(),
});

export const reviewEvidenceSchema = z.array(
  z.strictObject({
    fingerprint: hashSchema,
    source: sourceSchema,
    proofSha256: hashSchema,
    normalizedLength: z.int().positive(),
  }),
);

export const pastRetirementsSchema = z.array(
  retirementSchema.refine(({ date }) => Date.parse(date) <= Date.now(), 'Future retirement date'),
);
