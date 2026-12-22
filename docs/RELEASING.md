# Releasing rattle-lemmas

Protect `v*` tags and require BackendCat approval on the `npm-release`
environment before releasing. Use a stable package version and the matching
`v<version>` tag on reviewed main history. Verify the commit, workflow and
successful Release check before approving any deployment.

## First version

Leave the publish job unapproved and cancel it after the check. Download the
check's `release-<attempt>` artifact, unpack it and compare `sha256sum release.tgz`
with the digest logged by that check. Alternatively, in a fresh checkout of
the exact tag, run `npm ci` and `npm pack`, then use the resulting .tgz below.
The owner creates the public package from the file with npm login and 2FA.

```sh
npm login --registry=https://registry.npmjs.org
npm publish ./release.tgz --access public --ignore-scripts --registry=https://registry.npmjs.org
```

Do not rerun publish for this version.

## Later versions

When the next version is ready, open the npm package's Settings, Trusted
publishing, GitHub Actions. Set organization or user to `BackendCat`,
repository to `rattle-lemmas`, workflow filename to `release.yml` and
environment to `npm-release`. Under Allowed actions enable direct
`npm publish`. Staging alone is insufficient. Leave `npm dist-tag` disabled.
No npm token is needed.

Tag the next version and approve its checked deployment. The first successful
trusted publish must occur within two days of configuration. Delete and
recreate an expired configuration. See [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/).
