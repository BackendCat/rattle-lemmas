import { Link, useRouterState } from "@tanstack/react-router"
import { SearchIcon } from "lucide-react"

import { HeaderSearch } from "@/features/search"
import { REPOSITORY_URL } from "@site/shared/config"
import { cn } from "@/shared/lib/utils"
import { LogoMark } from "@/shared/ui/logo-mark"

const NAV_LINK =
  "rounded-full px-3 py-2 text-[14.5px] font-medium whitespace-nowrap text-soft-foreground hover:bg-card hover:text-foreground data-[status=active]:bg-raised data-[status=active]:text-foreground sm:px-3.5"

export function SiteHeader() {
  const onHome = useRouterState({
    select: (state) => state.location.pathname === "/",
  })

  return (
    <header className="mx-auto flex h-18 w-full max-w-[80rem] items-center gap-3 px-4 sm:gap-6 lg:px-6">
      <Link
        to="/"
        search={{}}
        className="flex shrink-0 items-center gap-2.5"
        aria-label="rattle-lemmas, home"
      >
        <LogoMark className="h-7.5 w-auto" />
        <span className="text-[18px] font-title max-[430px]:sr-only">
          rattle-lemmas
        </span>
      </Link>
      {onHome ? null : (
        <div className="w-full max-w-80 max-md:hidden">
          <HeaderSearch />
        </div>
      )}
      <nav className="ml-auto flex items-center gap-0.5" aria-label="Main">
        <Link to="/browse/" className={NAV_LINK}>
          Catalog
        </Link>
        <Link to="/agents/" className={NAV_LINK}>
          For agents
        </Link>
        <a href={REPOSITORY_URL} className={cn(NAV_LINK, "max-sm:hidden")}>
          GitHub
        </a>
        {onHome ? null : (
          <Link
            to="/"
            search={{}}
            aria-label="Search"
            className="grid size-10 place-items-center rounded-full hover:bg-card md:hidden"
          >
            <SearchIcon aria-hidden className="size-5" />
          </Link>
        )}
      </nav>
    </header>
  )
}
