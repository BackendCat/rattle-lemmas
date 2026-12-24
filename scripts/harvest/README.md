# scripts/harvest

Looks through public Rattle repositories for statements that more than one owner
proved, and records them in `data/harvest/`. A statement with its proofs is a
**family**. A new family reaches search only after a review.

- `collect.mts` is `npm run harvest`. Its header lists the flags.
- `candidates.mts` decides what counts as a proof and as a family.
- `check-queue.mts` is the first step of `npm run ci`. It fails when a committed
  line of the queue or an extra witness changed.
- `reviewed-families.mts` reads the families that a review has settled.
- `harvest-summary.mts` refuses a scheduled run that did more than add or revive,
  and prints its counts for the job summary.
- `numbers.mts` counts what became of every family. With `--refresh` it writes
  `data/harvest/summary.json`.

The queue is a ledger: a row stays after its family is answered. The answer goes
to `data/review/answers.jsonl` or `data/review/promoted.json`.

The procedure is in
[Local harvest and review](../../docs/MAINTAINING.md#local-harvest-and-review).
`.github/workflows/harvest.yml` runs the same harvest every four hours. See
[Scheduled harvest](../../docs/MAINTAINING.md#scheduled-harvest).
