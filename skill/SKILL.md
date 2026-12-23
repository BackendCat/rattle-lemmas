---
name: rattle-lemmas
description: Find an AnTT proof or import before writing a helper lemma in Rattle.
license: MIT
---

# Find a lemma before proving it

Search before proving a helper. The commands need Node 22 or newer. With the MCP
server connected, call `find_lemma` and `show_lemma` instead. They return the
same answers as JSON.

## Search

By goal, by name, or by the definitions in the statement:

```sh
npx -y rattle-lemmas find '(xs : List A) -> length (reverse xs) = length xs'
npx -y rattle-lemmas find drop_take_swap
npx -y rattle-lemmas find length take
```

- The first line of the output says how the query was read, `readAs` in the
  JSON. Use `--as goal`, `--as name` or `--as uses` to correct a misread query.
- If no result fits, try the definitions from the goal before proving it
  locally.

## Check the result

- Compare premises and definitions with your goal.
- Follow `instead` for a private lemma. It names the import or proof to use.

## Use it

```sh
npx -y rattle-lemmas show <id>
```

This prints the setup, examples and sources.

1. Paste a matching example or use the import.
2. If the result includes `moduleParameters`, use the complete `importFile` from
   `show` or `show_lemma`. Keep the supporting imports and adapt the module name
   to your project.
3. Run `antt check src` in the consuming project.
