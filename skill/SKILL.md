---
name: rattle-lemmas
description: Find an AnTT proof or import before writing a helper lemma in Rattle.
license: MIT
---

Search before proving a helper. Use Node 22 or newer.
Run `npx -y rattle-lemmas find '(xs : List A) -> length (reverse xs) = length xs'`.
For a name try `npx -y rattle-lemmas find drop_take_swap`.
For definitions try `npx -y rattle-lemmas find length take`.
Use `--as goal`, `--as name` or `--as uses` to correct a misread query.
Run `npx -y rattle-lemmas show <id>` for setup, examples and sources.
Compare premises and definitions. Follow `instead` for a private lemma.
Paste a matching example or use the import. If the result includes
`moduleParameters`, use the complete `importFile` from `show` or `show_lemma`.
Keep the supporting imports and adapt the module name to your project.
Run `antt check src` in the consuming project.
If no result fits, try the definitions from the goal before proving it locally.
