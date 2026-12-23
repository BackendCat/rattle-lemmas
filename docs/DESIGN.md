# Lemma search and checking

How the index is made, why its answers can be trusted, and how the search is
measured. For the commands see [usage](USING.md) and
[maintenance](MAINTAINING.md). For the parts of the program see the
[architecture](architecture/overview.md).

The index answers two questions for an AnTT goal:

- Is there a reusable declaration?
- Can a short checked proof solve this particular statement?

A declaration may serve many goals. Search returns it once, with the best
matching application.

The idea came from [Rattle Index](https://safdafang.github.io/rattle-index/), a
catalogue of Rattle and AnTT projects: it lists the projects, this lists the
lemmas.

## Words used here

| Word | Meaning |
| --- | --- |
| Pin | The Rattle revision in `UPSTREAM`. It selects the source, the definitions and the checker. |
| Fingerprint | The hash of a normalized statement and the definitions it names. |
| Family | One statement with the proofs of it found in repositories. |
| Witness | One of those proofs: repository, commit, path and line. |
| Recipe | A reviewed proof line with its imports and parameters. |
| Application | A recipe that proves a goal with a declaration. |
| Card | The record of one lemma in the index. |

## Evidence and identity

### Which lemmas Rattle has

The scanner reads signatures, section binders, use lists and exports from the
pinned source. It expands calls to section-local declarations with their
implicit context. Visibility follows public exports. Private helpers remain
source references.

### Which definitions a statement uses

- For each public statement the builder reads AnTT tokens in the defining
  project, including the binders of enclosing anonymous sections. It checks the
  reported names against their definition sites and stores the distinct
  references in `uses`. Module imports and renames are local to the file.
- Private helpers can lack a generated project, so their names come from the
  source scan.

Neither path rewrites the reviewed fingerprints.

### Statements that only their section can state

The signature audit finds public lemmas whose printed statement AnTT does not
accept elsewhere.

1. It tries aliases outside anonymous sections, below the lines with which a
   section opens its notation.
2. For named parameterized modules it uses a separate consumer for each public
   import and statement.
3. It tests the imports of the failures alone and records them in
   `data/rattle/unprintable.json`.

The index keeps these lemmas with a `notice`. One that can be imported shows its
statement as the source has it. One whose import AnTT refuses names the modules
that are missing.

### What counts as the same fact

Discovery fingerprints preserve the normalized statement and the definition
spellings recorded at review. The syntactic scan can miss unfamiliar
propositions or include a data definition. Compare the hypotheses too.

### Where the reviews are

| File | What it records |
| --- | --- |
| `data/review/families.jsonl` | The first observations, sources and expected upstream targets |
| `data/harvest/queue.jsonl` | Subsequent discovery |
| `data/review/answers.jsonl` | Reviewed proofs with their own witnesses |
| `data/review/promoted.json` | The evidence of declarations promoted to the library |

- Changes in discovery order, coverage or preferred witness leave the reviewed
  recipes intact.
- Owner handles and proof hashes help identify repeated work, but cannot
  establish independence.
- The licence gate retains links for unrecognized or conflicting terms.

## Trust and distribution

### What a successful check covers

The builder compares the checked library with `data/cards/`, checks every
library import from a consumer, and verifies recipes in separate scratch
modules. A successful check covers the recorded goal, definitions and pin.

A public route inferred from source can still require a generated project,
extensions or module arguments. Mount and assumption metadata travel with the
index.

### What the index consists of

These files under `data/index/` are committed together:

| File | Content |
| --- | --- |
| `<area>.jsonl` | The cards of one area |
| `areas.json` | The number of cards in each area |
| `counts.json` | The counts for the README and the site |
| `projects.json` | The project catalogue: mounts, extensions and axioms |
| `reexports.json` | The original definition behind each other name |
| `names.json` | The other public names of Rattle by module |
| `LEMMAS.md` | All areas as one page to read |

- The builder follows named and module re-exports to their original definitions.
  A qualified search term can match another spelling only through that mapping.
- With `names.json`, a search for a name without a lemma says where it is
  exported instead of calling it unknown.

### How a search ranks

The CLI and MCP server read those files offline. They share normalization,
ranking and summaries.

- Exact fingerprints precede structural matches and lexical overlap.
- Operators contribute to structure. Only identifiers contribute to name
  overlap.
- Shared definitions alone are labelled `uses`.
- Scores express ranking evidence, never proof validity.

The order of the criteria is the list in `cli/search/criteria.mts`.

## Evaluation

The evaluator resolves each expected declaration by source location and name.
Hidden targets require a checked proof with the same fingerprint. It reports
exact card identity and agreement on a public import separately.

The second-owner holdout tests other witnesses of known families. Its ASCII
variant applies one transliteration table to every statement.

The results are in [Evaluation](MAINTAINING.md#evaluation).
