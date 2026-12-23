// Opens the served site in a real browser: every main screen of both designs
// at two widths and in both themes, then the behaviour a reader relies on.
// Needs `pnpm serve` running. Exits non-zero when a check fails.
import { execFileSync } from "node:child_process"
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { chromium } from "playwright"
import type { BrowserContextOptions, Page } from "playwright"

import { readIndex } from "../../../cli/catalog/read-index.mts"
import { createSearch, installedPlanner } from "../../../cli/search/search.mts"
import { TEST_ID } from "../src/config/test-id.ts"
import { lemmaSlug } from "../src/lemma/slug.ts"
import { isListed } from "../src/lemma/summary.ts"
import type { LemmaSummary, Manifest } from "../src/lemma/types.ts"
import { DATA, REPOSITORY } from "./paths.mts"

const SITE = process.env.SITE ?? "http://localhost:4793"
const SHOTS = resolve(import.meta.dirname, "../shots")
const TIMEOUT = { timeout: 60_000 }
const WIDTHS = [1440, 390]
const THEMES = ["dark", "light"] as const

const byTestId = (id: string) => `[data-testid="${id}"]`
const SETTLED = `${byTestId(TEST_ID.RESULT_ROW)}, ${byTestId(TEST_ID.NO_RESULT)}`
const TITLE = byTestId(TEST_ID.LEMMA_TITLE)

const query = (text: string, as?: string) =>
  `?q=${encodeURIComponent(text)}${as ? `&as=${as}` : ""}`

// One lemma of every kind, and the shapes that strain the page.
const LEMMAS = {
  tactic: "tactic.and-right",
  rattle: "native.List.length-reverse",
  "rattle-uses": "native.List.take_of_length-le",
  library: "rattle_lemmas.Slice.drop_take_swap",
  private: "Rattle.alloc.crate.proofs.Impls.Orders.text-matches_eq",
  "private-instead": "Rattle.core.crate.proofs.Values.Bits.fewer_zeros",
  "link-only": "family.14",
  evidence: "family.167",
  warning: "family.70",
  parameters: "Rattle.core.specs.Derive.Drops.earlier",
  axioms: "",
  withheld: "",
  longest: "",
}

interface Screen {
  name: string
  path: string
  wait?: string
}

const cards = readIndex()
fillLemmas()
const slugs = lemmaSlugs()

const DESIGNS = [
  {
    name: "main",
    base: "/",
    lemma: (slug: string) => `/lemma/${slug}/`,
    failure: "The lemma index did not load.",
    screens: [
      {
        name: "home-filtered",
        path: "/?topic=bits&checked=1",
        wait: byTestId(TEST_ID.CATALOG_ROW),
      },
      { name: "about", path: "/about/" },
      { name: "browse-kind", path: "/browse/rattle/" },
      {
        name: "browse-module",
        path: "/browse/rattle-lemmas/rattle_lemmas.Slice/",
      },
      { name: "top", path: "/top/" },
      { name: "projects", path: "/projects/" },
      { name: "project", path: "/projects/jpg/roarproof/" },
      { name: "designs", path: "/designs/" },
      { name: "not-found", path: "/lemma/not.a.lemma/" },
    ] satisfies Screen[],
  },
  {
    name: "classic",
    base: "/classic/",
    lemma: (slug: string) => `/classic/lemma/?id=${slug}`,
    failure: "The search index could not be loaded.",
    screens: [
      {
        name: "browse-kind",
        path: "/classic/browse/?kind=rattle",
        wait: byTestId(TEST_ID.BROWSE_MODULE),
      },
      {
        name: "browse-module",
        path: "/classic/browse/?kind=rattle-lemmas&module=rattle_lemmas.Slice",
        wait: "text=drop_take_swap",
      },
      {
        name: "not-found",
        path: "/classic/nothing/here/",
        wait: "text=Page not found",
      },
      {
        name: "lemma-not-found",
        path: "/classic/lemma/?id=not.a.lemma",
        wait: "text=Page not found",
      },
    ] satisfies Screen[],
  },
]
type Design = (typeof DESIGNS)[number]

const PARITY: [text: string, as?: "goal" | "name" | "uses"][] = [
  // More lemmas fit it equally well than the list has places.
  ["a + b = b + a"],
  // Found only with spaces around the operators.
  ["n+0=n"],
  ["(a b : Bool) -> a && b = true -> b = true"],
  ["(xs : List A) -> length (reverse xs) = length xs"],
  [
    "(a b : Nat) (xs : List A) -> drop a (take (a + b) xs) = take b (drop a xs)",
  ],
  [
    "(p q : Bool) \u2192 p || q \u2261 true \u2192 (p \u2261 true) \u228e (q \u2261 true)",
    "goal",
  ],
  ["length take"],
  ["append length", "uses"],
  ["std.Option.get", "uses"],
  ["drop_take_swap"],
  ["take", "name"],
  ["family.14"],
  ["family.167"],
  ["std.Path.\u2219-\u2219\u207B\u00B9"],
  ["fewer_zeros", "name"],
  ["did_open"],
  ["zzz_nothing"],
]

rmSync(SHOTS, { recursive: true, force: true })
mkdirSync(SHOTS, { recursive: true })
const browser = await chromium.launch()
const checks: Record<string, boolean | string> = {}
const problems: string[] = []

for (const design of DESIGNS) {
  await screens(design)
  await parity(design)
  await copies(design)
  await behaviour(design)
  await indexFailure(design)
}
await mainOnly()
checks["no page errors, no requests to other hosts"] =
  problems.length === 0 || problems.join("; ")
await browser.close()

writeFileSync(join(SHOTS, "checks.json"), JSON.stringify(checks, null, 2))
const failed = Object.entries(checks).filter(([, passed]) => passed !== true)
console.log(`${Object.keys(checks).length - failed.length} checks passed`)
for (const [name, reason] of failed) console.log(`FAILED ${name}: ${reason}`)
if (failed.length) process.exitCode = 1

function fillLemmas() {
  const listed = cards.filter(isListed)
  const byLength = listed.toSorted(
    (one, other) =>
      (other.statement?.length ?? 0) - (one.statement?.length ?? 0)
  )
  LEMMAS.longest = byLength[0].id
  LEMMAS.withheld = listed.find(({ statement }) => statement === null)?.id ?? ""
  LEMMAS.axioms =
    listed.find(({ id }) => id.startsWith("reals_classical."))?.id ?? ""
}

function lemmaSlugs() {
  return Object.entries(LEMMAS).map(
    ([name, id]) => [name, lemmaSlug(id), id] as const
  )
}

async function open(options: BrowserContextOptions = {}) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    colorScheme: "dark",
    ...options,
  })
  await context.grantPermissions(["clipboard-read", "clipboard-write"])
  const page = await context.newPage()
  page.on("pageerror", (error) =>
    problems.push(`${page.url()}: ${error.message}`)
  )
  page.on("console", (message) => {
    // The browser itself reports the misses these checks ask for.
    if (message.type() === "error" && !message.text().includes("404"))
      problems.push(`${page.url()}: ${message.text()}`)
  })
  page.on("request", (request) => {
    if (!/^(data|blob):/.test(request.url()) && !request.url().startsWith(SITE))
      problems.push(`${page.url()} asked ${request.url()}`)
  })
  return page
}

async function visit(page: Page, path: string, wait?: string) {
  await page.goto(SITE + path, { waitUntil: "networkidle" })
  if (wait) await page.waitForSelector(wait, TIMEOUT)
}

async function screens({ name: design, base, lemma, screens: own }: Design) {
  const list: Screen[] = [
    { name: "home", path: base },
    { name: "results-goal", path: base + query(PARITY[1][0]), wait: SETTLED },
    { name: "results-uses", path: base + query("length take"), wait: SETTLED },
    {
      name: "results-private",
      path: base + query("fewer_zeros", "name"),
      wait: SETTLED,
    },
    {
      name: "no-result",
      path: base + query("(xs : List A) -> foo (bar xs) = baz"),
      wait: SETTLED,
    },
    {
      name: "invalid",
      path: base + query("(".repeat(70), "goal"),
      wait: '[role="alert"]',
    },
    { name: "browse", path: `${base}browse/` },
    { name: "agents", path: `${base}agents/` },
    ...slugs.map(([name, slug]) => ({
      name: `lemma-${name}`,
      path: lemma(slug),
      wait: TITLE,
    })),
    ...own,
  ]
  for (const width of WIDTHS)
    for (const colorScheme of THEMES) {
      const page = await open({
        viewport: { width, height: width === 390 ? 844 : 900 },
        colorScheme,
      })
      const wide: string[] = []
      for (const { name, path, wait } of list) {
        await visit(page, path, wait)
        if (
          await page.evaluate(
            () => document.documentElement.scrollWidth > window.innerWidth
          )
        )
          wide.push(name)
        await page.screenshot({
          path: join(SHOTS, `${design}-${name}-${width}-${colorScheme}.png`),
          fullPage: true,
        })
      }
      checks[`${design}: no horizontal overflow at ${width}, ${colorScheme}`] =
        wide.length === 0 || wide.join(", ")
      await page.context().close()
    }
}

async function parity({ name, base }: Design) {
  const search = createSearch(cards)
  const plan = installedPlanner(cards)
  const page = await open()
  for (const [text, as] of PARITY) {
    const { results, readAs, equalMatchesNotShown, message } = search(
      plan(text, as)
    )
    const wanted = results.map(({ id }) => id).join(" ")
    await visit(page, base + query(text, as), SETTLED)
    const found = await page.$$eval(byTestId(TEST_ID.RESULT_ROW), (rows) =>
      rows.map((row) => row.getAttribute("data-lemma-id")).join(" ")
    )
    checks[`${name}: ranks as the package: ${text} (${readAs})`] =
      found === wanted || `${found} instead of ${wanted}`
    if (results.length && message)
      checks[`${name}: shows the message of the package: ${text}`] = (
        (await page.textContent(byTestId(TEST_ID.SEARCH_STATE))) ?? ""
      ).includes(message)
    if (name !== "main") continue
    const told = page.locator(byTestId(TEST_ID.EQUAL_MATCHES))
    const count = (await told.count()) ? await told.textContent() : undefined
    checks[`main: tells the equal matches left out: ${text}`] =
      parseInt(count ?? "0", 10) === (equalMatchesNotShown ?? 0)
  }
  await page.context().close()
}

// Everything the page offers for a project is something `show` prints.
async function copies({ name: design, lemma }: Design) {
  const page = await open()
  const offered =
    /^Copy: (import line|complete example|setup commands|project settings|complete file)/
  for (const [name, slug, id] of slugs) {
    const printed = execFileSync(
      join(REPOSITORY, "node_modules/.bin/tsx"),
      ["cli/cli.mts", "show", "--", id],
      { cwd: REPOSITORY, encoding: "utf8" }
    )
    await visit(page, lemma(slug), TITLE)
    const buttons = await page.getByRole("button", { name: offered }).all()
    const wrong: string[] = []
    for (const button of buttons) {
      const label = await button.getAttribute("aria-label")
      await button.click()
      const text = await page.evaluate(() => navigator.clipboard.readText())
      if (!text || !printed.includes(text)) wrong.push(label ?? "")
    }
    const missing = !buttons.length && printed.includes("Merge into")
    checks[
      `${design}: copies what show prints, ${name}, ${buttons.length} buttons`
    ] = (!wrong.length && !missing) || wrong.join(", ") || "no buttons"
  }
  await page.context().close()
}

async function behaviour({ name, base, lemma }: Design) {
  const page = await open()
  const input = byTestId(TEST_ID.SEARCH_INPUT)
  for (const text of ["true", "123", "null"]) {
    await visit(page, base + query(text), SETTLED)
    checks[`${name}: ?q=${text} stays text`] =
      (await page.inputValue(input)) === text
  }

  await visit(page, base + query("length take"), SETTLED)
  await page.fill(input, "drop_take_swap")
  await page.press(input, "Enter")
  await page.waitForSelector(TITLE, TIMEOUT)
  checks[`${name}: Enter opens the answer for the new text`] =
    page.url() === SITE + lemma(LEMMAS.library)

  await page.goBack()
  await page.waitForSelector(SETTLED, TIMEOUT)
  checks[`${name}: Back returns to the results`] =
    (await page.inputValue(input)) === "drop_take_swap"
  await page.context().close()
}

async function indexFailure({ name, base, failure }: Design) {
  const context = await browser.newContext()
  const page = await context.newPage()
  await page.route("**/data/index.jsonl.gz", (route) => route.abort())
  await page.goto(SITE + base + query("length take"))
  await page.waitForSelector(`text=${failure}`, TIMEOUT)
  await page.screenshot({
    path: join(SHOTS, `${name}-index-failure-1440-light.png`),
    fullPage: true,
  })
  await page.unroute("**/data/index.jsonl.gz")
  await page.getByRole("button", { name: /again|Retry/ }).click()
  await page.waitForSelector(SETTLED, TIMEOUT)
  checks[`${name}: a retry after a failed load searches again`] = true
  await context.close()
}

// The menu of narrow screens by keyboard, and the way to a project.
async function navigation() {
  const page = await open({ viewport: { width: 360, height: 740 } })
  await visit(page, "/agents/")
  const menu = page.getByRole("button", { name: "Menu" })
  const sections = page.getByRole("navigation", { name: "Main" })
  checks["main: the header fits at 360"] = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth
  )
  await menu.press("Enter")
  await page.screenshot({ path: join(SHOTS, "main-menu-360-dark.png") })
  await page.keyboard.press("Escape")
  checks["main: Escape closes the menu"] = !(await sections.isVisible())
  await menu.press("Enter")
  await page.keyboard.press("Tab")
  await page.keyboard.press("Tab")
  await page.keyboard.press("Enter")
  await page.waitForURL(`${SITE}/top/`, TIMEOUT)
  checks["main: the menu works by keyboard and closes on a new page"] =
    !(await sections.isVisible())

  await visit(page, "/projects/")
  await page
    .getByRole("textbox", { name: "Name or description" })
    .filter({ visible: true })
    .fill("ROARPROOF")
  await page.waitForURL("**/projects/?repository=ROARPROOF", TIMEOUT)
  checks["main: projects are filtered by name"] =
    (await page.locator(byTestId(TEST_ID.PROJECT_ROW)).count()) === 1
  await page.getByRole("link", { name: "roarproof" }).click()
  await page.waitForURL(`${SITE}/projects/jpg/roarproof/`, TIMEOUT)
  checks["main: a project opens from the list"] = true
  await page.context().close()
}

// The table of projects: its address has the whole view, groups open in place
// and the header stays while the rows scroll.
async function projectsTable() {
  const page = await open()
  const rows = page.locator(byTestId(TEST_ID.PROJECT_ROW))
  const stars = () =>
    rows.evaluateAll((all) =>
      all.map((row) => parseInt(row.children[5].textContent, 10) || 0)
    )

  await visit(page, "/projects/")
  const author = page.locator(byTestId(TEST_ID.AUTHOR_ROW)).first()
  const closed = await rows.count()
  const listed =
    closed + (await page.locator(byTestId(TEST_ID.AUTHOR_ROW)).count())
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 })
    checks[`main: a closed group hides its repositories at ${width}`] =
      (await page.locator("tbody tr:visible").count()) === listed
  }
  await page.setViewportSize({ width: WIDTHS[0], height: 900 })
  await author.getByRole("button").click()
  await page.waitForURL("**/projects/?open=*", TIMEOUT)
  const opened = await rows.count()
  checks["main: a group of an author opens in place"] = opened > closed
  await page.reload({ waitUntil: "networkidle" })
  checks["main: an open group is in the address"] =
    (await rows.count()) === opened

  await visit(page, "/projects/?group=off")
  await page.getByRole("link", { name: "Stars" }).click()
  await page.waitForURL("**/projects/?*sort=-stars*", TIMEOUT)
  const found = await stars()
  checks["main: projects are sorted by stars"] =
    found[0] > 0 && found.every((count, at) => !at || count <= found[at - 1])

  await page.mouse.wheel(0, 3000)
  await page.waitForFunction(() => window.scrollY > 1000)
  checks["main: the header of the projects stays in sight"] =
    (await page.locator("thead").boundingBox())?.y === 0
  await page.context().close()
}

// A project that left GitHub stays listed, but nothing leads to its address.
async function goneProjects() {
  const { goneProjects: gone } = JSON.parse(
    readFileSync(join(DATA, "data/manifest.json"), "utf8")
  ) as Manifest
  const page = await open()
  for (const repo of gone) {
    const dead = page.locator(`a[href^="https://github.com/${repo}"]`)
    await visit(page, `/projects/${repo}/`)
    const told = await page.getByText("no longer public").count()
    let links = await dead.count()
    const lemma = page.locator("main li a[data-row-link]").first()
    await visit(page, (await lemma.getAttribute("href")) ?? "", TITLE)
    links += await dead.count()
    checks[`main: ${repo} is told to be gone and not linked`] =
      told === 1 && links === 0
  }
  await page.context().close()
}

// A lemma nobody can import leads to another one of the same fact.
async function readyLemmas() {
  const ready = JSON.parse(
    readFileSync(join(DATA, "data/ready.json"), "utf8")
  ) as Record<string, LemmaSummary>
  const page = await open()
  for (const [id, { id: use, paste }] of Object.entries(ready)) {
    await visit(page, `/lemma/${lemmaSlug(id)}/`, TITLE)
    const links = page.locator(`main a[href="/lemma/${lemmaSlug(use)}/"]`)
    const [firstLine] = paste?.split("\n") ?? []
    checks[`main: ${id} names ${use}`] =
      (await links.count()) === 1 &&
      ((await page.textContent("main")) ?? "").includes(firstLine)
  }
  await page.context().close()
}

// The choice of a theme outlives the page, and choosing the system's theme
// again forgets it. The snake crosses only for readers who allow motion.
async function theme(reducedMotion: "reduce" | "no-preference") {
  const page = await open({ reducedMotion })
  const root = () =>
    page.evaluate(() => ({ ...document.documentElement.dataset }))
  const toggle = page.getByRole("button", {
    name: "Switch between light and dark",
  })
  await visit(page, "/agents/")
  await toggle.click()
  checks[`main: the snake crosses, motion ${reducedMotion}`] =
    "wiping" in (await root()) === (reducedMotion === "no-preference")
  await page.waitForFunction(() => {
    const { choice, wiping } = document.documentElement.dataset
    return choice === "light" && wiping === undefined
  })
  await page.reload({ waitUntil: "networkidle" })
  checks[`main: a chosen theme is kept, motion ${reducedMotion}`] =
    (await root()).choice === "light"
  await toggle.click()
  await page.waitForFunction(() => {
    const { choice, wiping } = document.documentElement.dataset
    return choice === undefined && wiping === undefined
  })
  await page.reload({ waitUntil: "networkidle" })
  checks[`main: the system's theme needs no choice, motion ${reducedMotion}`] =
    (await root()).choice === undefined
  await page.context().close()
}

// Addresses of the time when the catalog had a page of its own.
async function oldCatalog() {
  const page = await open()
  await page.goto(`${SITE}/browse/?topic=bits&checked=1`)
  await page.waitForSelector(byTestId(TEST_ID.CATALOG_ROW), TIMEOUT)
  const { pathname, searchParams } = new URL(page.url())
  checks["main: an old catalog link keeps its filters on the home page"] =
    pathname === "/" &&
    searchParams.get("topic") === "bits" &&
    searchParams.has("checked")
  await page.context().close()
}

async function mainOnly() {
  await navigation()
  await projectsTable()
  await goneProjects()
  await readyLemmas()
  await theme("reduce")
  await theme("no-preference")
  await oldCatalog()
  const context = await browser.newContext({ javaScriptEnabled: false })
  const page = await context.newPage()
  await page.goto(`${SITE}/lemma/${LEMMAS.library}/`)
  const text = (await page.textContent("main")) ?? ""
  checks["main: a lemma page is complete without JavaScript"] =
    text.includes("from rattle_lemmas.Slice use drop_take_swap") &&
    text.includes("take b (drop a xs)")
  await page.goto(`${SITE}/projects/`)
  checks["main: every project is listed without JavaScript"] =
    (await page.locator("tbody tr a:visible").count()) ===
    (await page.locator("tbody tr a").count())
  await context.close()

  const redirects = JSON.parse(
    readFileSync(join(DATA, "redirects.json"), "utf8")
  ) as Record<string, string>
  const visitor = await open()
  for (const [old, current] of Object.entries(redirects)) {
    await visitor.goto(`${SITE}/lemma/${old}/`)
    await visitor.waitForURL(`${SITE}/lemma/${current}/`, TIMEOUT)
    checks[`main: ${old} leads to ${current}`] = true
    await visit(visitor, `/classic/lemma/?id=${old}`, TITLE)
    checks[`classic: ${old} opens ${current}`] = true
  }
  await visit(visitor, `/classic/lemma/${LEMMAS.library}/`, TITLE)
  checks["classic: a lemma address of the main form opens"] =
    visitor.url() === `${SITE}/classic/lemma/?id=${LEMMAS.library}`
  await visitor.context().close()
}
