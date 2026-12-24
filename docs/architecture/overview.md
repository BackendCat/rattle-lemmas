# Architecture

rattle-lemmas has two halves. `cli/` is the program that ships: it searches an
index of proved lemmas, offline, from the command line or as an MCP server.
`scripts/` is the maintenance that builds the index: it harvests repeated
proofs, promotes some of them to the library in `src/`, and has AnTT check
everything. The program never imports the scripts. The two meet in the files of
`data/index/`.

Background: [how search and trust work](../DESIGN.md),
[maintenance and releases](../MAINTAINING.md). Diagram sources are in
[`diagrams/`](diagrams/), also as a StarUML model,
[`model.mdj`](diagrams/model.mdj). `npm run docs:diagrams` renders them.

## Use cases

Who uses rattle-lemmas for what, and through which command?

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="diagrams/img/dark/use-cases.svg">
  <img src="diagrams/img/light/use-cases.svg" alt="UML use case diagram: with the package, a proof author finds a proved lemma (find), gets what it takes to use it (show) and connects a Rattle checkout (setup); an AI agent finds and shows through the MCP tools find_lemma and show_lemma. In the repository, a maintainer harvests repeated proofs, promotes a proof to a lemma, rebuilds the generated files, checks everything and releases a version, which includes the check; a scheduled workflow harvests too. Harvest and promote read GitHub, promote, regenerate and ci run the AnTT checker, and a release goes to npm.">
</picture>

A search and its follow-up need nothing but the package. Some lemmas need
`setup` before their import works, and `show` says which.

## Code map

Where does each part live, and what depends on what?

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="diagrams/img/dark/code-map.svg">
  <img src="diagrams/img/light/code-map.svg" alt="Package diagram: scripts/ has the folders shared, harvest, index, library, checks and release, where each one imports only from those before it, and docs, and scripts/ imports every folder of cli/, never the other way. In cli/, cli.mts loads commands/, which loads mcp/ and setup/ on demand; commands/ and mcp/ both import show/, search/, query/ and catalog/. search/ imports show/, query/ and catalog/; show/ imports catalog/ and setup/; query/ imports catalog/. cli/ reads the shipped files data/index/, harvest/retirements.json and src/; scripts/ reads and writes these and the rest of data/: harvest/, review/, rattle/, search/ and cards/.">
</picture>

No two folders import each other, and `scripts/checks/layers.test.mts` keeps it
that way. Start in `cli/commands/main.mts` for the program and in the `scripts`
of `package.json` for maintenance. The library in `src/` is AnTT, not
TypeScript: it imports `std` and `native` from a Rattle checkout, and the few
core definitions it needs are copied to `src/Vendor/`.

## From a proof on GitHub to the index

Which file comes from where, and who may change it?

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="diagrams/img/dark/data-path.svg">
  <img src="diagrams/img/light/data-path.svg" alt="Component diagram: harvest/collect.mts reads public GitHub repositories and the pinned Rattle and writes the append-only queue.jsonl and witnesses.json, and retirements.json. The maintainer reviews the queue, writes answers.jsonl and families.jsonl, and runs library/promote.mts, which adds to src and promoted.json. library/write-cards.mts turns the library into cards. index/build-index.mts compares the cards with the library and combines it with the answers, the families and the pinned Rattle into data/index, which find, show and mcp read together with the retirements.">
</picture>

A harvest only proposes: a queued family reaches search after a person answers
or promotes it. The builder also reads smaller reviewed files, such as
`data/review/replacements.json` and `data/rattle/licences.json`, and
`data/rattle/unprintable.json`, the lemmas that need a notice, which
`scripts/checks/audit-sections.mts` rewrites for a new revision of Rattle.
[Maintaining](../MAINTAINING.md#keeping-the-library-current) has the commands
and the review rules.

## Life of a harvested proof

I see a proof on GitHub. Where is it in the pipeline, and why?

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="diagrams/img/dark/proof-life.svg">
  <img src="diagrams/img/light/proof-life.svg" alt="UML state diagram: the harvest reads a repository and keeps each finished proof as a candidate in .cache/harvest.json. When two owners have different proofs of one statement, the family is queued in queue.jsonl; another copy of a queued proof becomes an extra witness in witnesses.json. A queued family waits for a review, or stays because a lemma states it already or no licence permits a copy. A maintainer answers it with a short proof in answers.jsonl, which the index build turns into an example, or promotes it into src, which becomes a library lemma that can later be renamed. The first sample in families.jsonl becomes family cards. An example whose proofs have all gone from GitHub is retired in retirements.json, and returns when the harvest finds a proof again.">
</picture>

Most proofs stop early: one owner is not enough, and a queued family without a
permitted licence never reaches search. The link-only results in search come
from the first sample, not from the queue. `scripts/harvest/candidates.mts`
decides what is queued and with which status, and
[Maintaining](../MAINTAINING.md#local-harvest-and-review) has the steps that a
person takes.

## One search

What happens between the typed query and the printed answer?

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="diagrams/img/dark/find.svg">
  <img src="diagrams/img/light/find.svg" alt="UML sequence diagram: find.mts on the command line, or server.mts for the MCP tool find_lemma, checks the text with searchError, reads the index and creates the planner and the search once, plans the text as a goal, a name or a list of definitions, and calls search. reply.mts asks rank.mts, which ranks each of the three in its own way: a name by id or name, definitions by use, a goal by comparing statements. It keeps the best five and counts equal matches that it left out; reply.mts resolves each hit into a result. The answer is printed as text or JSON, and the MCP server returns the same JSON.">
</picture>

The command line and the MCP server run the same functions, so their JSON is the
same. The order of the results is the list of criteria in
`cli/search/criteria.mts`, each deciding only between entries that all earlier
ones consider equal.

## Card model

What can a card hold, and what does a user ever see of it?

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="diagrams/img/dark/card-model.svg">
  <img src="diagrams/img/light/card-model.svg" alt="UML class diagram. Stored: every Card has an id, name, statement, definitions, sources and whether it was checked, and may have module parameters, an import file and a notice. Upstream (rattle, rattle-private), Registry (rattle-lemmas), Family (link-only, or evidence for a Rattle lemma) and CheckedGoal extend it; Tactic and Application are checked goals with a proof. Importable cards add imports and applications. A Resolution picks the card to show, its evidence and a replacement. Printed: LemmaSummary, extended by SearchResult for find and Guide for show, with optional Evidence and Replacement. Fields that are never printed, such as the fingerprint, area and owner count, are grey.">
</picture>

The stored card and the printed reply are separate types, so a new field of a
card stays private until `cli/show/output.mts` copies it by name. The JSON of
`find` and `show` has the fields in the lower half. The text output is shorter.
