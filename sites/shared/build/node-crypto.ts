import { sha256Hex } from "../src/sha256.ts"

// What the package needs of node:crypto, for the browser: one SHA-256 of one
// text.
export function createHash(_algorithm: "sha256") {
  return {
    update: (text: string) => ({
      digest: (_encoding: "hex") => sha256Hex(text),
    }),
  }
}
