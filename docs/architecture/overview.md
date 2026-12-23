# Architecture

rattle-lemmas has two halves. `cli/` is the program that ships: it searches an index of proved lemmas, offline, from the command line or as an MCP server. `scripts/` is the maintenance that builds the index: it harvests repeated proofs, promotes some of them to the library in `src/`, and has AnTT check everything. The program never imports the scripts. The two meet in the files of `data/index/`.

Background: [how search and trust work](../DESIGN.md), [maintenance and releases](../MAINTAINING.md). Diagram sources are in [`diagrams/`](diagrams/), also as a StarUML model, [`model.mdj`](diagrams/model.mdj). `npm run docs:diagrams` renders them.

## Use cases

Who uses rattle-lemmas for what, and through which command?

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="diagrams/img/dark/use-cases.svg">
  <img src="diagrams/img/light/use-cases.svg" alt="UML use case diagram: with the package, a proof author finds a proved lemma (find), gets what it takes to use it (show) and connects a Rattle checkout (setup); an AI agent finds and shows through the MCP tools find_lemma and show_lemma. In the repository, a maintainer harvests repeated proofs, promotes a proof to a lemma, rebuilds the generated files, checks everything and releases a version, which includes the check; a weekly workflow harvests too. Harvest and promote read GitHub, promote, regenerate and ci run the AnTT checker, and a release goes to npm.">
</picture>

A search and its follow-up need nothing but the package. Some lemmas need `setup` before their import works, and `show` says which.

## Code map

Where does each part live, and what depends on what?

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="diagrams/img/dark/code-map.svg">
  <img src="diagrams/img/light/code-map.svg" alt="Package diagram: scripts/ has the folders shared, harvest, index, library, checks and release, where each one imports only from those before it, and docs, and scripts/ imports every folder of cli/, never the other way. In cli/, cli.mts loads commands/, which loads mcp/ and setup/ on demand; commands/ and mcp/ both import show/, search/, query/ and catalog/. search/ imports show/, query/ and catalog/; show/ imports catalog/ and setup/; query/ imports catalog/. cli/ reads the shipped files data/index/, review-retirements.json and src/; scripts/ reads and writes these and the rest of data/.">
</picture>

No two folders import each other, and `scripts/checks/layers.test.mts` keeps it that way. Start in `cli/commands/main.mts` for the program and in the `scripts` of `package.json` for maintenance. The library in `src/` is AnTT, not TypeScript: it imports `std` and `native` from a Rattle checkout, and the few core definitions it needs are copied to `src/Vendor/`.

## From a proof on GitHub to the index

Which file comes from where, and who may change it?

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="diagrams/img/dark/data-path.svg">
  <img src="diagrams/img/light/data-path.svg" alt="Component diagram: harvest/collect.mts reads public GitHub repositories and the pinned Rattle and writes the append-only queue.jsonl and harvest-witnesses.json, and review-retirements.json. The maintainer reviews the queue, writes answers.jsonl and families.jsonl, and runs library/promote.mts, which adds to src and promoted.json. library/write-cards.mts turns the library into cards. index/build-index.mts compares the cards with the library and combines it with the answers, the families and the pinned Rattle into data/index, which find, show and mcp read together with the retirements.">
</picture>

A harvest only proposes: a queued family reaches search after a person answers or promotes it. The builder also reads smaller reviewed files, such as `data/review/replacements.json` and `data/rattle/licences.json`, and `data/rattle/unprintable.json`, the lemmas that need a notice, which `scripts/checks/audit-sections.mts` rewrites for a new revision of Rattle. [Maintaining](../MAINTAINING.md#keeping-the-library-current) has the commands and the review rules.

## One search

What happens between the typed query and the printed answer?

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="diagrams/img/dark/find.svg">
  <img src="diagrams/img/light/find.svg" alt="UML sequence diagram: find.mts on the command line, or server.mts for the MCP tool find_lemma, checks the text with searchError, reads the index and creates the planner and the search once, plans the text as a goal, a name or a list of definitions, and calls search. reply.mts asks rank.mts, which returns the card of an id, or compares by definitions or by goal and name, and keeps the best five; reply.mts resolves each hit into a result. The answer is printed as text or JSON, and the MCP server returns the same JSON.">
</picture>

The command line and the MCP server run the same functions, so their JSON is the same. The order of the results is the list of criteria in `cli/search/criteria.mts`, each deciding only between entries that all earlier ones consider equal.
