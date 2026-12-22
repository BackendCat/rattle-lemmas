import { TEST_ID } from "@site/shared/config"
import { KIND_ORDER, Topic } from "@site/shared/lemma"
import type { KindModules, LemmaKind, LemmaSummary } from "@site/shared/lemma"
import { CatalogSort, IndexState, useCatalog } from "@site/shared/search"
import type { CatalogPage } from "@site/shared/search"
import { Link } from "@tanstack/react-router"
import { ChevronDownIcon, LayoutGridIcon, SearchIcon } from "lucide-react"
import { useEffect, useState } from "react"
import type { ReactNode } from "react"

import {
  KIND_COPY,
  KindMark,
  LemmaRow,
  TOPIC_COPY,
  TileSize,
  TopicTile,
} from "@/entities/lemma"
import { IndexFailure, IndexLoading } from "@/features/search"
import { cn } from "@/shared/lib/utils"
import { CopyButton } from "@/shared/ui/copy-field"
import { PageHeading } from "@/shared/ui/page-heading"
import { LINK_BUTTON } from "@/shared/ui/pill"

export type CatalogSearch = {
  kind?: LemmaKind | undefined
  topic?: Topic | undefined
  checked?: string | undefined
  find?: string | undefined
  sort?: CatalogSort | undefined
  page?: string | undefined
}

const SORT_LABEL: Record<CatalogSort, string> = {
  [CatalogSort.AUTHORS]: "Most authors",
  [CatalogSort.NAME]: "Name",
}
const FIND_DELAY_MS = 180
// Filters share one address, so only the whole search tells them apart.
const EXACT = { exact: true }

type BrowsePageProps = {
  kinds: KindModules[]
  indexBytes: number
  search: CatalogSearch
  onSearch: (search: CatalogSearch) => void
}

export function BrowsePage({
  kinds,
  indexBytes,
  search,
  onSearch,
}: BrowsePageProps) {
  const { kind, topic, checked, find, sort = CatalogSort.AUTHORS } = search
  const page = Math.max(1, Number(search.page) || 1)
  const { status, page: list } = useCatalog({
    kind,
    topic,
    checked: Boolean(checked),
    find,
    sort,
    page,
  })
  const [facetsOpen, setFacetsOpen] = useState(false)
  const all = kinds.reduce((sum, { count }) => sum + count, 0)
  const failed = status.state === IndexState.FAILED

  return (
    <>
      <PageHeading title="Catalog">
        Every lemma we know of, whoever proved it.
      </PageHeading>
      <div className="grid items-start gap-x-6 gap-y-3 lg:grid-cols-[17rem_minmax(0,1fr)]">
        <button
          type="button"
          aria-expanded={facetsOpen}
          onClick={() => setFacetsOpen((open) => !open)}
          className={cn(LINK_BUTTON, "h-12 lg:hidden")}
        >
          Filters
          <ChevronDownIcon
            aria-hidden
            className={cn("size-4", facetsOpen && "rotate-180")}
          />
        </button>
        <div
          className={cn(
            "flex flex-col gap-5 surface px-2 py-4 lg:sticky lg:top-4 lg:max-h-[calc(100svh-2rem)] lg:overflow-y-auto",
            !facetsOpen && "max-lg:hidden"
          )}
        >
          <Facets title="What you get">
            <Facet
              search={{ ...search, kind: undefined }}
              active={!kind}
              mark={<LayoutGridIcon aria-hidden className="mx-1.5 size-4" />}
              label="Everything"
              count={sumOf(list?.kinds) ?? all}
            />
            {KIND_ORDER.map((value) => (
              <Facet
                key={value}
                search={{ ...search, kind: value }}
                active={kind === value}
                mark={<KindMark kind={value} className="mx-1.5" />}
                label={KIND_COPY[value].meaning}
                count={
                  list
                    ? (list.kinds[value] ?? 0)
                    : kinds.find((entry) => entry.kind === value)?.count
                }
              />
            ))}
          </Facets>
          <Facets title="Topic">
            <Facet
              search={{ ...search, topic: undefined }}
              active={!topic}
              mark={<LayoutGridIcon aria-hidden className="mx-1.5 size-4" />}
              label="All topics"
              count={sumOf(list?.topics)}
            />
            {Object.values(Topic).map((value) => (
              <Facet
                key={value}
                search={{ ...search, topic: value }}
                active={topic === value}
                mark={<TopicTile topic={value} size={TileSize.SMALL} />}
                label={TOPIC_COPY[value].label}
                count={list ? (list.topics[value] ?? 0) : undefined}
              />
            ))}
          </Facets>
        </div>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 pb-3.5">
            <FindField
              key={find === undefined ? "empty" : "set"}
              value={find ?? ""}
              onChange={(next) =>
                onSearch(withFilter(search, { find: next || undefined }))
              }
            />
            <Link
              to="/browse/"
              search={withFilter(search, {
                checked: checked ? undefined : "1",
              })}
              activeOptions={EXACT}
              aria-current={checked ? "true" : undefined}
              className={cn(
                LINK_BUTTON,
                "h-11.5 bg-card hover:bg-raised",
                checked && "bg-checked/16 text-checked hover:bg-checked/24"
              )}
            >
              Checked here
              <span className="font-normal opacity-80">
                {list?.checked.toLocaleString("en")}
              </span>
            </Link>
          </div>

          {failed ? (
            <IndexFailure message={status.message} />
          ) : (
            <>
              <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-1 pb-3">
                <p aria-live="polite" className="text-soft-foreground">
                  <strong className="text-[24px] font-title text-foreground">
                    {(list?.total ?? all).toLocaleString("en")}
                  </strong>{" "}
                  {list?.total === 1 ? "lemma" : "lemmas"}
                </p>
                <p className="flex gap-4 text-[14.5px] text-muted-foreground">
                  Sort by
                  {Object.values(CatalogSort).map((value) => (
                    <Link
                      key={value}
                      to="/browse/"
                      search={withFilter(search, { sort: value })}
                      activeOptions={EXACT}
                      aria-current={value === sort ? "true" : undefined}
                      className="hover:text-foreground aria-[current]:font-semibold aria-[current]:text-foreground"
                    >
                      {SORT_LABEL[value]}
                    </Link>
                  ))}
                </p>
              </div>
              <Rows list={list} kinds={kinds} indexBytes={indexBytes} />
              {list && list.pages > 1 ? (
                <Pager
                  search={search}
                  page={Math.min(page, list.pages)}
                  pages={list.pages}
                />
              ) : null}
            </>
          )}
        </div>
      </div>
    </>
  )
}

function sumOf(counts: Partial<Record<string, number>> | undefined) {
  if (!counts) return undefined
  return Object.values(counts).reduce<number>(
    (sum, count = 0) => sum + count,
    0
  )
}

// Any new filter starts from the first page.
function withFilter(
  search: CatalogSearch,
  change: CatalogSearch
): CatalogSearch {
  return { ...search, page: undefined, ...change }
}

function Facets({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h2 className="px-3 pb-1.5 text-[14px] font-semibold">{title}</h2>
      <ul>{children}</ul>
    </div>
  )
}

type FacetProps = {
  search: CatalogSearch
  active: boolean
  mark: ReactNode
  label: string
  count: number | undefined
}

function Facet({ search, active, mark, label, count }: FacetProps) {
  return (
    <li>
      <Link
        to="/browse/"
        search={{ ...search, page: undefined }}
        activeOptions={EXACT}
        aria-current={active ? "true" : undefined}
        className={cn(
          "flex h-9.5 items-center gap-2.5 rounded-xl px-2 text-[14.5px] text-soft-foreground hover:bg-raised hover:text-foreground",
          active &&
            "bg-raised-2 font-semibold text-foreground hover:bg-raised-2",
          count === 0 && !active && "opacity-45"
        )}
      >
        {mark}
        <span className="min-w-0 flex-1 truncate">{label}</span>
        <span className="text-[13px] font-normal text-muted-foreground">
          {count?.toLocaleString("en")}
        </span>
      </Link>
    </li>
  )
}

type FindFieldProps = {
  value: string
  onChange: (value: string) => void
}

function FindField({ value, onChange }: FindFieldProps) {
  const [text, setText] = useState(value)

  useEffect(() => {
    if (text === value) return
    const timer = setTimeout(() => onChange(text), FIND_DELAY_MS)
    return () => clearTimeout(timer)
  }, [text, value, onChange])

  return (
    <label className="flex h-11.5 min-w-60 flex-1 items-center gap-2.5 rounded-full bg-card px-4.5 focus-within:outline-2 focus-within:outline-ring">
      <SearchIcon aria-hidden className="size-4.5 text-muted-foreground" />
      <span className="sr-only">Filter by name, module or text</span>
      <input
        id="catalog-find"
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder="Filter by name, module or text"
        spellCheck={false}
        autoComplete="off"
        className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted-foreground focus-visible:outline-none sm:text-[15px]"
      />
    </label>
  )
}

type RowsProps = {
  list: CatalogPage | undefined
  kinds: KindModules[]
  indexBytes: number
}

function Rows({ list, kinds, indexBytes }: RowsProps) {
  if (!list)
    return (
      <>
        <p role="status" className="surface p-6 text-soft-foreground">
          <IndexLoading bytes={indexBytes} />
        </p>
        <noscript>
          <p className="px-1 pt-4">Without JavaScript, open a list by kind:</p>
          <ul className="px-1 pt-2">
            {kinds.map(({ kind, count }) => (
              <li key={kind}>
                <a className="prose-link" href={`/browse/${kind}/`}>
                  {KIND_COPY[kind].meaning}, {count.toLocaleString("en")}
                </a>
              </li>
            ))}
          </ul>
        </noscript>
      </>
    )
  if (!list.items.length)
    return (
      <div className="flex flex-col items-start gap-4 surface p-6">
        <p className="text-soft-foreground">
          No lemma fits all of these filters.
        </p>
        <Link to="/browse/" search={{}} className={LINK_BUTTON}>
          Clear filters
        </Link>
      </div>
    )
  return (
    <ul className="flex flex-col gap-2.5">
      {list.items.map((item) => (
        <li key={item.id} data-testid={TEST_ID.CATALOG_ROW}>
          <LemmaRow lemma={item} action={<PasteButton item={item} />} />
        </li>
      ))}
    </ul>
  )
}

function PasteButton({ item }: { item: LemmaSummary }) {
  if (!item.paste) return null
  return (
    <CopyButton text={item.paste} label={`what to paste for ${item.name}`} />
  )
}

type PagerProps = {
  search: CatalogSearch
  page: number
  pages: number
}

function Pager({ search, page, pages }: PagerProps) {
  return (
    <nav
      aria-label="Pages"
      className="flex items-center justify-center gap-4 pt-7 text-[14.5px] text-soft-foreground"
    >
      {page > 1 ? (
        <Link
          to="/browse/"
          search={{ ...search, page: String(page - 1) }}
          className={LINK_BUTTON}
        >
          Previous
        </Link>
      ) : null}
      <span>
        Page {page} of {pages.toLocaleString("en")}
      </span>
      {page < pages ? (
        <Link
          to="/browse/"
          search={{ ...search, page: String(page + 1) }}
          className={LINK_BUTTON}
        >
          Next
        </Link>
      ) : null}
    </nav>
  )
}
