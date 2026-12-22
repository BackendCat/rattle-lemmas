import { Link, useRouterState } from "@tanstack/react-router"
import { SearchIcon } from "lucide-react"

import { HeaderSearch } from "@/features/search"
import { Logo } from "@/shared/ui/logo-mark"

import { SiteNavigation } from "./site-navigation"

export function SiteHeader() {
  const onHome = useRouterState({
    select: (state) => state.location.pathname === "/",
  })

  return (
    <header className="mx-auto flex h-18 w-full max-w-[80rem] items-center gap-3 px-4 sm:gap-5 lg:px-6">
      <Link to="/" search={{}} className="shrink-0">
        <Logo />
      </Link>
      {onHome ? null : (
        <div className="w-full max-w-72 max-md:hidden">
          <HeaderSearch />
        </div>
      )}
      <div className="ml-auto flex items-center gap-1">
        {onHome ? null : (
          <Link
            to="/"
            search={{}}
            aria-label="Search"
            className="grid size-11 place-items-center rounded-full hover:bg-card md:hidden"
          >
            <SearchIcon aria-hidden className="size-5" />
          </Link>
        )}
        <SiteNavigation />
      </div>
    </header>
  )
}
