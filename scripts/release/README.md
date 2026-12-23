# scripts/release

What users can rely on, and the package they get.

- `public.mts` writes `public.json`, the list of every id, name, command, flag,
  exit code and JSON field that is public. Its `checkPublic`, called by
  `../checks/ci.mts`, compares that file with the code and with the last release.
- `pack-test.mts` is `npm run pack-test`. It packs the package, installs it in
  an empty project and uses it there. Much of what it runs is in `../checks/`.

Nothing here publishes. `.github/workflows/release.yml` does, and the steps are
in [Releasing rattle-lemmas](../../docs/MAINTAINING.md#releasing-rattle-lemmas).
