// Puts the two built applications and their data into one folder, as GitHub
// Pages will serve them. Files are linked, not copied.
import assert from "node:assert/strict"
import {
  existsSync,
  linkSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs"
import { dirname, join } from "node:path"

import { CLASSIC_BASE, MAIN_BASE } from "../src/config/constants.ts"
import { DATA, DIST, SITES } from "./paths.mts"
import { redirectPage } from "./redirect-page.mts"

// GitHub Pages stops at 1 GB.
const SIZE_WARNING_BYTES = 800 * 1024 * 1024

rmSync(DIST, { recursive: true, force: true })
const sizes = {
  main: linkTree(join(SITES, "main/dist/client"), join(DIST, MAIN_BASE)),
  classic: linkTree(
    join(SITES, "classic/dist/client"),
    join(DIST, CLASSIC_BASE)
  ),
  data: linkTree(DATA, DIST),
}
writeRedirects()

const total = sizes.main + sizes.classic + sizes.data
for (const [part, bytes] of Object.entries({ ...sizes, total }))
  console.log(`${part.padEnd(8)}${(bytes / 1e6).toFixed(1)} MB`)
if (total > SIZE_WARNING_BYTES)
  console.warn(
    `WARNING: the site is ${total} bytes, above 800 MB. GitHub Pages allows 1 GB.`
  )

function linkTree(from: string, to: string) {
  const files = readdirSync(from, { recursive: true, withFileTypes: true })
  let bytes = 0
  for (const file of files) {
    if (!file.isFile()) continue
    const source = join(file.parentPath, file.name)
    const target = join(to, source.slice(from.length))
    mkdirSync(dirname(target), { recursive: true })
    linkSync(source, target)
    bytes += statSync(source).size
  }
  return bytes
}

// A renamed lemma keeps its old address in both designs.
function writeRedirects() {
  const redirects = JSON.parse(
    readFileSync(join(DATA, "redirects.json"), "utf8")
  ) as Record<string, string>
  for (const [old, current] of Object.entries(redirects)) {
    const page = join(DIST, "lemma", old, "index.html")
    assert.ok(!existsSync(page), `${old} is both a lemma and an old id`)
    mkdirSync(dirname(page), { recursive: true })
    writeFileSync(page, redirectPage(current))
  }
}
