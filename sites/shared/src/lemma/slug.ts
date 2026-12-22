import { sha256Hex } from "../sha256.ts"

// "u" so a character outside the BMP becomes one "_", not two.
const UNSAFE = /[^A-Za-z0-9._-]/gu
const HASH_LENGTH = 10

// The browser twin of slug() in tools/site.mts, which needs Node. The data
// build compares the two for every id.
export function lemmaSlug(id: string) {
  const readable = id.replace(UNSAFE, "_")
  return readable === id
    ? id
    : `${readable}~${sha256Hex(id).slice(0, HASH_LENGTH)}`
}
