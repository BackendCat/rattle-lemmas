import { Link, useRouterState } from "@tanstack/react-router"
import { SearchIcon } from "lucide-react"

import { HeaderSearch } from "@/features/search"
import { ThemeToggle } from "@/features/theme"

import { LogoLink } from "./logo-link"
import { SiteNavigation } from "./site-navigation"

export function SiteHeader() {
  const onHome = useRouterState({
    select: (state) => state.location.pathname === "/",
  })

  return (
    <header className="mx-auto flex h-18 w-full max-w-[80rem] items-center gap-3 px-4 max-[359px]:gap-1 max-[359px]:px-2.5 sm:gap-6 lg:px-6">
      <LogoLink
        label="rattle-lemmas, home"
        className="gap-2.5"
        markClassName="h-6.5 sm:h-7.5"
        nameClassName="text-[18px] max-[500px]:sr-only"
      />
      {onHome ? null : (
        <div className="w-full max-w-80 max-lg:hidden">
          <HeaderSearch />
        </div>
      )}
      <div className="ml-auto flex items-center gap-0.5">
        <SiteNavigation />
        {onHome ? null : (
          <Link
            to="/"
            search={{}}
            aria-label="Search"
            className="grid size-10 place-items-center rounded-full hover:bg-card lg:hidden"
          >
            <SearchIcon aria-hidden className="size-5" />
          </Link>
        )}
        <ThemeToggle />
      </div>
    </header>
  )
}
