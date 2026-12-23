/**
 * What the planner makes of the user's text, and all that the search gets to see of it.
 * @module
 */

/** One reading of the user's text. Usually a single field is set. */
export interface Query {
  /** The text reads as prose, not as a goal. */
  readonly invalid?: boolean;

  /** A goal in AnTT or ASCII spelling. */
  readonly statement?: string | undefined;

  /** Other readings of the same goal, where an unused hypothesis is an implicit parameter. */
  readonly alternatives?: readonly string[] | undefined;

  /** Definitions that the lemma has to mention. */
  readonly names?: readonly string[] | undefined;

  /** The name or id of a lemma. */
  readonly name?: string | undefined;

  /** The normalized statement with its definitions, for callers that have only the hash. */
  readonly fingerprint?: string;
}
