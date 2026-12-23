// Writes everything the two sites read, from the package's own code: the
// public JSON of scripts/release/site.mts, the search index and the module lists.
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import {
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs"
import { dirname, join } from "node:path"
import { gzipSync } from "node:zlib"

import type { Lemma as IndexCard } from "../../../cli/catalog/card.mts"
import { readRecords, writeRecords } from "../../../cli/catalog/jsonl.mts"
import { readIndex } from "../../../cli/catalog/read-index.mts"
import { RELEASE } from "../../../cli/paths.mts"
import { slug, writeSite } from "../../../scripts/release/site.mts"
import type { GithubSnapshot } from "../src/lemma/github.ts"
import type { RattleIndexSnapshot } from "../src/lemma/rattle-index.ts"
import { KIND_ORDER } from "../src/lemma/types.ts"
import type {
  KindModules,
  LemmaKind,
  LemmaSummary,
  Manifest,
  ModuleList,
  Project,
  ProjectList,
} from "../src/lemma/types.ts"
import { lemmaSlug } from "../src/lemma/slug.ts"
import { isListed, summarize } from "../src/lemma/summary.ts"
import { INDEX_PATH } from "../src/search/index-file.ts"
import type { IndexHeader } from "../src/search/index-file.ts"
import { llmsText } from "./llms-text.mts"
import {
  DATA,
  GITHUB_SNAPSHOT,
  RATTLE_INDEX_SNAPSHOT,
  REPOSITORY,
} from "./paths.mts"
import { repeatedProofs } from "./repeated-proofs.mts"
import { sitemap } from "./sitemap.mts"

const INDEX_WARNING_BYTES = 4 * 1024 * 1024

const started = performance.now()
rmSync(DATA, { recursive: true, force: true })
const cards = readIndex()
for (const { id } of cards) assert.equal(lemmaSlug(id), slug(id))
writeSite(DATA, cards)
writeIndex(cards)

const lemmas = cards.filter(isListed).map(summarize)
const browse = KIND_ORDER.map((kind) => writeModules(kind, lemmas))
write("data/browse.json", browse)
const { top, projects, repeated } = repeatedProofs(cards)
const github = readGithub(projects)
const rattleIndex = JSON.parse(
  readFileSync(RATTLE_INDEX_SNAPSHOT, "utf8")
) as RattleIndexSnapshot
write("data/top.json", top)
write("data/projects.json", listProjects(projects))
for (const project of projects)
  write(`data/projects/${project.repo}.json`, {
    ...project,
    rattleIndex: rattleIndex.repositories[project.repo],
  } satisfies Project)
const manifest = buildManifest(cards, lemmas)
write("data/manifest.json", manifest)
writeFileSync(join(DATA, "llms.txt"), llmsText(manifest))
writeFileSync(join(DATA, "sitemap.xml"), sitemap(lemmas, browse, projects))

const seconds = ((performance.now() - started) / 1000).toFixed(1)
console.log(
  `Wrote ${cards.length} records, ${lemmas.length} lemmas, in ${seconds} s`
)
if (manifest.indexBytes > INDEX_WARNING_BYTES)
  console.warn(
    `WARNING: the compressed index is ${manifest.indexBytes} bytes, above 4 MB. Split it before it grows further.`
  )

function writeIndex(records: IndexCard[]) {
  const header: IndexHeader = {
    ...RELEASE,
    count: records.length,
    reexports: readJson("data/index/reexports.json"),
    unlisted: readJson("data/index/names.json"),
  }
  const plain = join(DATA, "index.jsonl")
  writeRecords(plain, [header, ...records])
  const lines = [...readRecords(plain)].length
  assert.equal(lines, records.length + 1)
  mkdirSync(dirname(join(DATA, INDEX_PATH)), { recursive: true })
  writeFileSync(
    join(DATA, INDEX_PATH),
    gzipSync(readFileSync(plain), { level: 9 })
  )
  rmSync(plain)
}

function writeModules(kind: LemmaKind, all: LemmaSummary[]): KindModules {
  const members = all.filter((lemma) => lemma.kind === kind)
  const groups = Map.groupBy(members, moduleOrTopic)
  const modules = [...groups]
    .sort(([one], [other]) => one.localeCompare(other, "en"))
    .map(([module, items]) => {
      const list: ModuleList = { kind, module, items }
      write(`data/browse/${kind}/${lemmaSlug(module)}.json`, list)
      return { module, slug: lemmaSlug(module), count: items.length }
    })
  return { kind, count: members.length, modules }
}

// Proofs to paste and links have no module.
function moduleOrTopic({ module, topic }: LemmaSummary) {
  return module ?? topic.charAt(0).toUpperCase() + topic.slice(1)
}

function readGithub(all: Project[]): GithubSnapshot {
  const github = JSON.parse(
    readFileSync(GITHUB_SNAPSHOT, "utf8")
  ) as GithubSnapshot
  const unknown = all.filter(({ repo }) => !(repo in github.repositories))
  if (unknown.length)
    console.warn(
      `WARNING: ${unknown.length} projects are not in the GitHub snapshot. Run pnpm snapshot.`
    )
  return github
}

function listProjects(all: Project[]): ProjectList {
  const numbers = new Map<string, number>()
  const numberOf = ({ id }: LemmaSummary) => {
    const number = numbers.get(id) ?? numbers.size
    numbers.set(id, number)
    return number
  }
  return {
    githubReadOn: github.takenOn,
    categoriesMadeOn: rattleIndex.madeOn,
    projects: all.map(({ repo, licences, lemmas: proved }) => ({
      repo,
      licences,
      lemmas: proved.map(numberOf),
      ready: proved.filter(({ ready }) => ready).map(numberOf),
      category: rattleIndex.repositories[repo]?.category,
      github: github.repositories[repo],
    })),
  }
}

function buildManifest(records: IndexCard[], all: LemmaSummary[]): Manifest {
  const { scan, families } = readJson<Pick<Manifest, "scan" | "families">>(
    "data/harvest/summary.json"
  )
  const { counts: kinds } = JSON.parse(
    readFileSync(join(DATA, "api/v1/kinds.json"), "utf8")
  ) as { counts: Manifest["kinds"] }
  assert.equal(
    all.length,
    KIND_ORDER.reduce((sum, kind) => sum + kinds[kind], 0)
  )
  return {
    ...RELEASE,
    commit: execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: REPOSITORY,
      encoding: "utf8",
    }).trim(),
    kinds,
    records: records.length,
    checked: all.filter(({ checked }) => checked).length,
    families,
    projects: projects.length,
    goneProjects: projects
      .filter(({ repo }) => github.repositories[repo] === null)
      .map(({ repo }) => repo),
    repeated,
    scan: {
      through: scan.through,
      repositoriesSeen: scan.repositoriesSeen,
      pending: scan.pending,
    },
    indexBytes: sizeOf(INDEX_PATH),
    kindBytes: Object.fromEntries(
      KIND_ORDER.map((kind) => [kind, sizeOf(`api/v1/kind/${kind}.jsonl`)])
    ) as Manifest["kindBytes"],
  }
}

function sizeOf(path: string) {
  return statSync(join(DATA, path)).size
}

function readJson<TData>(path: string) {
  return JSON.parse(readFileSync(join(REPOSITORY, path), "utf8")) as TData
}

function write(path: string, value: unknown) {
  const target = join(DATA, path)
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, JSON.stringify(value))
}
