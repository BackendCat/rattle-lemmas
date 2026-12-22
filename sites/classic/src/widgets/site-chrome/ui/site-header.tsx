import { Link, useRouterState } from "@tanstack/react-router"
import { SearchIcon } from "lucide-react"

import { HeaderSearch } from "@/features/search"

import { REPOSITORY_URL } from "@site/shared/config"
import { cn } from "@/shared/lib/utils"
import { LogoMark } from "@/shared/ui/logo-mark"

const NAV_LINK =
  "rounded-full px-3.5 py-2 font-medium whitespace-nowrap text-muted-foreground hover:text-foreground data-[status=active]:bg-raised data-[status=active]:text-foreground"

export function SiteHeader() {
  const onHome = useRouterState({
    select: (state) => state.location.pathname === "/",
  })

  return (
    <header className="axis-grid relative z-10 mx-auto h-(--header) w-full max-w-[82.5rem] items-center px-4 max-lg:flex max-lg:gap-4 sm:max-lg:gap-7 lg:px-5">
      <Link
        to="/"
        search={{}}
        className="flex items-center gap-2.5 lg:col-start-1"
        aria-label="rattle-lemmas search"
      >
        <LogoMark className="size-6" />
        <span className="text-[17px] font-title max-sm:hidden sm:text-[18px]">
          rattle-lemmas
        </span>
      </Link>
      <div className="flex min-w-0 flex-1 items-center gap-4 sm:gap-7 lg:col-start-3">
        <nav
          className="flex items-center max-lg:-ml-1 sm:gap-1 lg:-ml-3.5"
          aria-label="Main"
        >
          <Link to="/browse/" className={NAV_LINK}>
            Browse
          </Link>
          <Link to="/agents/" className={NAV_LINK}>
            For agents
          </Link>
          <a href={REPOSITORY_URL} className={cn(NAV_LINK, "max-sm:hidden")}>
            GitHub
          </a>
        </nav>
        {onHome ? null : (
          <>
            <div className="ml-auto w-full max-w-72 max-md:hidden">
              <HeaderSearch />
            </div>
            <Link
              to="/"
              search={{}}
              aria-label="Search"
              className="ml-auto inline-flex size-10 items-center justify-center rounded-full hover:bg-raised md:hidden"
            >
              <SearchIcon aria-hidden className="size-5" />
            </Link>
          </>
        )}
      </div>
    </header>
  )
}
