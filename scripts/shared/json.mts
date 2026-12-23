/**
 * Writes the JSON files that are committed, all in one format.
 * @module
 */

import { writeFileSync } from 'node:fs';

export function writeJson(path: string, content: unknown, options?: { flag: 'wx' }) {
  writeFileSync(path, `${JSON.stringify(content, null, 2)}\n`, options);
}
