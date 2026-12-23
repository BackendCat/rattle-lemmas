import { TEST_ID } from "@site/shared/config"
import { KIND_ORDER, Topic } from "@site/shared/lemma"
import type { Manifest } from "@site/shared/lemma"
import { CatalogSort, IndexState, useCatalog } from "@site/shared/search"
import type { CatalogItem, CatalogPage } from "@site/shared/search"
import { Link } from "@tanstack/react-router"
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ChevronDownIcon,
  LayoutGridIcon,
  RotateCcwIcon,
  SearchIcon,
} from "lucide-react"
import type { LucideIcon } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import type { ReactNode } from "react"

import {
  KIND_COPY,
  KindMark,
  LemmaRow,
  TOPIC_COPY,
  TileSize,
  TopicTile,
} from "@/entities/lemma"
import { IndexFailure, IndexLoading, focusSearch } from "@/features/search"
import { useCountTo } from "@/shared/lib/use-count-to"
import { cn } from "@/shared/lib/utils"
import { CopyButton } from "@/shared/ui/copy-field"
import { StickyColumn } from "@/shared/ui/sticky-column"
import { BeadLoader } from "@/shared/ui/brand/bead-loader"
import { ICON_BUTTON, LINK_BUTTON } from "@/shared/ui/pill"

import type { CatalogSearch } from "../lib/catalog-search"

const SORT_LABEL: Record<CatalogSort, string> = {
  [CatalogSort.AUTHORS]: "Most re-proved",
  [CatalogSort.NAME]: "Name",
}
// Filters share one address, so only the whole search tells them apart.
const EXACT = { exact: true }

interface CatalogProps {
  manifest: Manifest
  search: CatalogSearch
}

export function Catalog({ manifest, search }: CatalogProps) {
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
  const top = useRef<HTMLDivElement>(null)
  const shownPage = useRef(page)
  const total = list?.total ?? 0
  const shownTotal = useCountTo(total)
  const failed = status.state === IndexState.FAILED
  const filtered = Boolean(kind ?? topic ?? checked ?? find)

  // A new page of rows starts from its first row.
  useEffect(() => {
    if (shownPage.current === page) return
    shownPage.current = page
    top.current?.scrollIntoView({ block: "start" })
  }, [page])

  return (
    <div
      ref={top}
      className="grid scroll-mt-4 items-start gap-x-6 gap-y-3 lg:grid-cols-[17rem_minmax(0,1fr)]"
    >
      <div className="flex gap-2 lg:hidden">
        <button
          type="button"
          aria-expanded={facetsOpen}
          onClick={() => setFacetsOpen((open) => !open)}
          className={cn(LINK_BUTTON, "h-12 flex-1")}
        >
          Filters
          <ChevronDownIcon
            aria-hidden
            className={cn("size-4", facetsOpen && "rotate-180")}
          />
        </button>
        <button
          type="button"
          aria-label="Search lemmas"
          onClick={() => focusSearch("smooth")}
          className={cn(LINK_BUTTON, "size-12 px-0")}
        >
          <SearchIcon aria-hidden className="size-5" />
        </button>
      </div>
      <StickyColumn
        className={cn(
          "flex flex-col gap-5 surface px-2 py-4",
          !facetsOpen && "max-lg:hidden"
        )}
      >
        <Facets title="What you get">
          <Facet
            search={{ ...search, kind: undefined }}
            active={!kind}
            mark={<LayoutGridIcon aria-hidden className="mx-1.5 size-4" />}
            label="Everything"
            count={list?.anyKind}
          />
          {KIND_ORDER.map((value) => (
            <Facet
              key={value}
              search={{ ...search, kind: value }}
              active={kind === value}
              mark={<KindMark kind={value} className="mx-1.5" />}
              label={KIND_COPY[value].meaning}
              count={list ? (list.kinds[value] ?? 0) : undefined}
            />
          ))}
        </Facets>
        <Facets title="Topic">
          <Facet
            search={{ ...search, topic: undefined }}
            active={!topic}
            mark={<LayoutGridIcon aria-hidden className="mx-1.5 size-4" />}
            label="All topics"
            count={list?.anyTopic}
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
        <Link
          to="/about/"
          hash="marks"
          className="self-center px-3 text-[14px] prose-link"
        >
          What the marks mean
        </Link>
      </StickyColumn>

      <div className="min-w-0">
        {failed ? (
          <IndexFailure message={status.message} />
        ) : (
          <>
            <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 bg-background px-1 py-3">
              <p
                aria-live="polite"
                className={cn(
                  "text-soft-foreground max-sm:flex-1",
                  !list && "invisible"
                )}
              >
                <span className="sr-only">{total.toLocaleString("en")}</span>
                <strong
                  aria-hidden
                  className="text-[24px] font-title text-foreground"
                >
                  {shownTotal.toLocaleString("en")}
                </strong>{" "}
                {list?.total === 1 ? "lemma" : "lemmas"}
                {find ? (
                  <>
                    {" "}
                    matching <code className="text-foreground">{find}</code>
                  </>
                ) : null}
              </p>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 max-sm:contents">
                <p className="flex gap-4 text-[14.5px] whitespace-nowrap text-muted-foreground max-sm:order-2 max-sm:flex-1 max-sm:gap-3">
                  <span className="max-sm:sr-only">Sort by</span>
                  {Object.values(CatalogSort).map((value) => (
                    <Link
                      key={value}
                      to="/"
                      search={withFilter(search, { sort: value })}
                      activeOptions={EXACT}
                      resetScroll={false}
                      aria-current={value === sort ? "true" : undefined}
                      className="hover:text-foreground aria-[current]:font-semibold aria-[current]:text-foreground"
                    >
                      {SORT_LABEL[value]}
                    </Link>
                  ))}
                </p>
                <Link
                  to="/"
                  search={withFilter(search, {
                    checked: checked ? undefined : "1",
                  })}
                  activeOptions={EXACT}
                  resetScroll={false}
                  aria-current={checked ? "true" : undefined}
                  className={cn(
                    LINK_BUTTON,
                    "bg-card hover:bg-raised max-sm:order-2 max-sm:px-3.5",
                    checked && "bg-checked/16 text-checked hover:bg-checked/24"
                  )}
                >
                  Checked here
                  <span className="font-normal opacity-80">
                    {list?.checked.toLocaleString("en")}
                  </span>
                </Link>
                {/* On a phone the count and the reset are the first line. */}
                <span aria-hidden className="order-1 w-full sm:hidden" />
                {filtered ? (
                  <Link
                    to="/"
                    search={search.sort ? { sort: search.sort } : {}}
                    resetScroll={false}
                    title="Reset filters"
                    aria-label="Reset filters"
                    className={ICON_BUTTON}
                  >
                    <RotateCcwIcon
                      aria-hidden
                      className="size-4.5 transition-transform duration-500 group-hover:-rotate-360 motion-reduce:transition-none"
                    />
                  </Link>
                ) : null}
              </div>
            </div>
            <Rows list={list} manifest={manifest} />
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

interface FacetProps {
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
        to="/"
        search={{ ...search, page: undefined }}
        activeOptions={EXACT}
        resetScroll={false}
        aria-current={active ? "true" : undefined}
        className={cn(
          "flex h-9.5 items-center gap-2.5 rounded-xl px-2 text-[14.5px] text-soft-foreground hover:bg-raised hover:text-foreground",
          active &&
            "bg-primary/22 font-semibold text-foreground hover:bg-primary/22",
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

interface RowsProps {
  list: CatalogPage | undefined
  manifest: Manifest
}

function Rows({ list, manifest }: RowsProps) {
  if (!list)
    return (
      <>
        <p
          role="status"
          className="flex items-center gap-4 surface p-6 text-soft-foreground"
        >
          <BeadLoader />
          <IndexLoading bytes={manifest.indexBytes} />
        </p>
        <noscript>
          <p className="px-1 pt-4">Without JavaScript, open a list by kind:</p>
          <ul className="px-1 pt-2">
            {KIND_ORDER.map((kind) => (
              <li key={kind}>
                <a className="prose-link" href={`/browse/${kind}/`}>
                  {KIND_COPY[kind].meaning},{" "}
                  {manifest.kinds[kind].toLocaleString("en")}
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
        <Link to="/" search={{}} resetScroll={false} className={LINK_BUTTON}>
          Clear filters
        </Link>
      </div>
    )
  return (
    <ul className="flex below-sticky flex-col gap-2.5">
      {list.items.map((item) => (
        <li key={item.id} data-testid={TEST_ID.CATALOG_ROW}>
          <LemmaRow lemma={item} action={<PasteButton item={item} />} />
        </li>
      ))}
    </ul>
  )
}

function PasteButton({ item }: { item: CatalogItem }) {
  if (!item.paste) return null
  return (
    <span className="-mr-2">
      <CopyButton text={item.paste} label={`what to paste for ${item.name}`} />
    </span>
  )
}

interface PagerProps {
  search: CatalogSearch
  page: number
  pages: number
}

function Pager({ search, page, pages }: PagerProps) {
  return (
    <nav
      aria-label="Pages"
      className="flex items-center justify-center gap-3 pt-7 text-[14.5px] text-soft-foreground"
    >
      <Turn
        search={search}
        page={page - 1}
        pages={pages}
        label="Previous page"
        icon={ArrowLeftIcon}
      />
      <span className="min-w-32 text-center">
        Page {page.toLocaleString("en")} of {pages.toLocaleString("en")}
      </span>
      <Turn
        search={search}
        page={page + 1}
        pages={pages}
        label="Next page"
        icon={ArrowRightIcon}
      />
    </nav>
  )
}

interface TurnProps extends PagerProps {
  label: string
  icon: LucideIcon
}

// At either end the arrow keeps its place but leads nowhere.
function Turn({ search, page, pages, label, icon: Icon }: TurnProps) {
  const arrow = <Icon aria-hidden className="size-4.5" />
  if (page < 1 || page > pages)
    return (
      <span
        role="link"
        aria-disabled
        aria-label={label}
        className="grid size-10 place-items-center rounded-full opacity-35"
      >
        {arrow}
      </span>
    )
  return (
    <Link
      to="/"
      search={{ ...search, page: page > 1 ? String(page) : undefined }}
      resetScroll={false}
      title={label}
      aria-label={label}
      className={ICON_BUTTON}
    >
      {arrow}
    </Link>
  )
}
