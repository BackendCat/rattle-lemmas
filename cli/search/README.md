# cli/search

Ranks the lemmas for one query. Start at `rank` in `rank.mts`: a goal, a name
and a list of definitions each have a function there, which collects candidates,
compares each with the query and keeps the five best.

- The order of results is the list in `scoresOf` in `criteria.mts`, most
  important first. A later score counts only when all earlier ones are equal.
- How close two goals are is decided in `closeness.mts`, on the shapes that
  `shape.mts` computes.
- A goal that finds nothing is searched once more with the spaces that
  `spacing.mts` adds.
- `reply.mts` turns the ranking into the JSON of `find`.

What the user's text means is decided earlier, in `../query/plan.mts`.

After a change, run `npm test` and `npx tsx scripts/checks/eval.mts`. The second
counts how often known goals find their lemma. Compare its numbers with
[the published table](../../docs/MAINTAINING.md#evaluation). `npm run ci` fails
when a lemma that the search found before is lost, and when the published table
is out of date.
