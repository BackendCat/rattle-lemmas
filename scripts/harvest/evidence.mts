/**
 * Schemas for the evidence files that a reviewer relies on.
 * @module
 */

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
  .refine((path) => !path.includes('\0') && path.split('/').every(isPlainSegment));

function isPlainSegment(segment: string) {
  return segment !== '' && segment !== '.' && segment !== '..';
}

export const sourceSchema = z.strictObject({
  repo: repoSchema,
  commit: commitSchema,
  path: pathSchema,
  line: z.int().positive(),
  licence: z.enum(Licence).nullable(),
});

const evidenceSchema = z.strictObject({
  fingerprint: hashSchema,
  source: sourceSchema,
  proofSha256: hashSchema,
  normalizedLength: z.int().positive(),
});

export const reviewEvidenceSchema = z.array(evidenceSchema);

export const pastRetirementsSchema = z.array(
  retirementSchema.refine(({ date }) => Date.parse(date) <= Date.now(), 'Future retirement date'),
);
