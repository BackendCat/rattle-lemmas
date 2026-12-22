# Releasing rattle-lemmas

Protect `v*` tags and require BackendCat approval on the `npm-release`
environment before releasing. Use a stable package version and the matching
`v<version>` tag on reviewed main history. Verify the commit, workflow and
successful Release check before approving any deployment.

Before each release, update the version in `package.json` and
`package-lock.json`. Update the exact `rattle-lemmas@` examples and
matching `blob/v<version>` links in `README.md` and `skill/SKILL.md`.
Keep dated snapshot links at their original commits. Run `npm run ci`
to verify the pins in the installed archive.

## First version

The check builds both AnTT binaries from the pinned checkout with a fresh
Cargo target and the npm and checker caches disabled. It installs and
tests one archive, checks its bytes against the install lockfile, then
records its file SHA-256 and uploads it as `release-<attempt>`.

Leave publish unapproved and cancel the pending deployment after the check.
Download the successful tag check's artifact for that attempt. Unpack the
artifact in a private, empty directory. Keep the directory unchanged
through publication and leave `release.tgz` intact. Get the
64-character `sha256` value from the same check's digest step. If the file
or digest is unavailable, repeat the check and use the new pair together.

As the owner with 2FA, run this block in Bash in the download directory.
Paste only the file digest at the prompt. A mismatch stops the release.

```bash
(
  set -e
  read -rp 'File SHA-256 from the tag check> ' EXPECTED
  [[ "$EXPECTED" =~ ^[0-9a-f]{64}$ ]]
  npm login --registry=https://registry.npmjs.org
  printf '%s  release.tgz\n' "$EXPECTED" | sha256sum --check
  npm publish ./release.tgz --access public --ignore-scripts --registry=https://registry.npmjs.org
)
```

Do not rerun publish for this version.

## Later versions

When the next version is ready, open the npm package's Settings, Trusted
publishing, GitHub Actions. Set organization or user to `BackendCat`,
repository to `rattle-lemmas`, workflow filename to `release.yml` and
environment to `npm-release`. Under Allowed actions enable direct
`npm publish`. Staging alone is insufficient. Leave `npm dist-tag` disabled.
No npm token is needed.

Tag the next version and approve its checked deployment. Publish downloads
by the successful check's artifact ID and verifies the file against the
check's SHA-256 before handing it directly to npm with scripts disabled.

The first successful trusted publish must occur within two days of
configuration. Delete and recreate an expired configuration.
See [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/).
