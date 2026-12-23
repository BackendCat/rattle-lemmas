# Lemma search and checking

The index answers two questions for an AnTT goal. Is there a reusable declaration?
Can a short checked proof solve this particular statement? A declaration may
serve many goals. Search returns it once, with the best matching application.
See [usage](USING.md) and [maintenance](MAINTAINING.md).

## Evidence and identity

* The pin in `UPSTREAM` selects the Rattle source, definitions and checker.
  The scanner reads signatures, section binders, use lists and exports. It
  expands calls to section-local declarations with their implicit context.
  The signature audit tries aliases outside anonymous sections, below the
  lines with which a section opens its notation. For named
  parameterized modules it uses a separate consumer for each public import
  and statement. It tests the imports of the failures alone and records them
  in `data/rattle/unprintable.json`. The index keeps these lemmas with a `notice`.
  One that can be imported shows its statement as the source has it. One
  whose import AnTT refuses names the modules that are missing.
  Visibility follows public exports. Private helpers remain source references.
* Discovery fingerprints preserve the normalized statement and the definition
  spellings recorded at review. The syntactic scan can miss unfamiliar
  propositions or include a data definition. Compare the hypotheses too.
* For each public statement the builder reads AnTT tokens in the defining
  project, including the binders of enclosing anonymous sections. It checks
  the reported names against their definition sites and stores the distinct
  references in `uses`. Module imports and renames are local to the file.
  Private helpers can lack a generated project, so their names come from
  the source scan. Neither path rewrites the reviewed fingerprints.
* `data/review/families.jsonl` records observations, sources and expected upstream
  targets. The queue records subsequent discovery. Owner handles and proof
  hashes help identify repeated work, but cannot establish independence.
  The licence gate retains links for unrecognized or conflicting terms.
* Reviewed proofs live in `data/review/answers.jsonl` with their own witnesses.
  Changes in discovery order, coverage or preferred witness leave those
  recipes intact. Promoted declarations keep evidence in `data/review/promoted.json`.

## Trust and distribution

The builder compares the checked registry with `data/cards/`, checks every
import from a consumer, and verifies recipes in separate scratch modules.
A successful check covers the recorded goal, definitions and pin. A public
route inferred from source can still require a generated project, extensions
or module arguments. Mount and assumption metadata travel with the index.

Area files, the project catalogue, `reexports.json` and `names.json` under
`data/index/` are committed together. The builder follows named and module
re-exports to their original definitions. A qualified search term can match
another spelling only through that mapping. `names.json` lists the other public
names of Rattle by module, so a search for one says where it is exported
instead of calling it unknown.
The CLI and MCP server read those files offline. They share normalization,
ranking and summaries. Exact fingerprints precede structural matches and
lexical overlap. Operators contribute to structure. Only identifiers
contribute to name overlap. Scores express ranking evidence, never proof
validity. Shared definitions alone are labelled `uses`.

## Evaluation

The evaluator resolves each expected declaration by source location and name.
Hidden targets require a checked proof with the same fingerprint.
It reports exact card identity and agreement on a public import separately.
The second-owner holdout tests other witnesses of known families. Its ASCII
variant applies one transliteration table to every statement.
