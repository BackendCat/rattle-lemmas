import { depthChange } from "./syntax.mts";
import type { Query } from "./rank.mts";

export const maxIdentifier = 256;

export function searchError({ name, names, statement }: Query) {
  if (statement !== undefined) {
    if (statement.length > 4096) return "Statement limit is 4096 characters.";
    if (!statement.trim()) return "Supply a nonempty statement.";
    let depth = 0;
    for (const char of statement) {
      depth = Math.max(0, depth + depthChange(char));
      if (depth > 64) return "Statement nesting limit is 64.";
    }
  }
  if (names && (names.length === 0 || names.length > 128)) return "Supply 1 to 128 names.";
  const invalid = (term: string) => term.length > maxIdentifier || !term.trim();
  if ((name !== undefined && invalid(name)) || names?.some(invalid)) {
    return "Names must contain 1 to " + maxIdentifier + " characters.";
  }
  if (!name && !names && !statement) return "Supply statement, names or name.";
}
