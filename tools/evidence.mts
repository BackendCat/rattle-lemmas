import { z } from "zod/v4";
import { validateRepo } from "./github.mts";

export const date = z.iso.datetime({ precision: 0 });
export const hash = z.string().regex(/^[a-f0-9]{64}$/);
export const commit = z.string().regex(/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/);
export const repo = z.string().transform(validateRepo);
export const path = z.string().endsWith(".antt").refine(s => !s.includes("\0") &&
  !s.split("/").some(part => !part || part === "." || part === ".."));
export const source = z.strictObject({
  repo, commit, path, line: z.int().positive(), licence: z.enum(["MIT", "Apache-2.0", "custom"]).nullable(),
});

export const reviewEvidence = z.array(z.strictObject({
  fingerprint: hash, source, proofSha256: hash, normalizedLength: z.int().positive(),
}));

export const retirement = z.strictObject({
  fingerprint: hash, date, reason: z.literal("no witnesses found in a complete scan"),
  extractionChange: z.string().trim().min(1).optional(),
  scan: z.strictObject({
    through: date, repositoriesSeen: z.int().positive(), heads: z.record(repo, commit.nullable()),
  }),
}).refine(({ date, scan }) => {
  const keys = Object.keys(scan.heads);
  return scan.through <= date && Date.parse(date) <= Date.now() && keys.length > 0 &&
    keys.length <= scan.repositoriesSeen && keys.every(key => key === key.toLowerCase());
}, "Invalid retirement scan");

export type Retirement = z.infer<typeof retirement>;
export const retirements = z.array(retirement);
