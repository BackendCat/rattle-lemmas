import { Link } from "@tanstack/react-router"
import { ArrowLeftIcon, ArrowRightIcon } from "lucide-react"
import type { LucideIcon } from "lucide-react"

import { ICON_BUTTON } from "@/shared/ui/pill"

import type { CatalogSearch } from "../lib/catalog-search"

interface PagerProps {
  search: CatalogSearch
  page: number
  pages: number
}

export function Pager({ search, page, pages }: PagerProps) {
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
