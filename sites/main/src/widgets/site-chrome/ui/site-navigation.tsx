import { REPOSITORY_URL } from "@site/shared/config"
import { Link, useRouterState } from "@tanstack/react-router"
import { MenuIcon } from "lucide-react"

import { SECTIONS } from "@/shared/config/sections"
import { GithubMark } from "@/shared/ui/github-mark"

const LIST_ID = "sections"

// One list of sections: a row where there is room for all of them, a menu on
// narrower screens. The menu is a native popover, so it opens without
// JavaScript, closes on Escape or a click outside and tells its state to
// screen readers.
export function SiteNavigation() {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })

  return (
    <>
      {/* A new page mounts a new, closed menu. */}
      <nav
        key={pathname}
        id={LIST_ID}
        popover="auto"
        aria-label="Main"
        className="navigation"
      >
        {Object.values(SECTIONS).map(({ to, label, icon: Icon }) => (
          <Link key={to} to={to}>
            <Icon aria-hidden className="section-icon" />
            {label}
          </Link>
        ))}
        <a href={REPOSITORY_URL}>
          <GithubMark />
          GitHub
        </a>
      </nav>
      <button
        type="button"
        popoverTarget={LIST_ID}
        className="flex h-10 items-center gap-2 rounded-full px-3 text-[14.5px] font-medium text-soft-foreground hover:bg-card hover:text-foreground xl:hidden"
      >
        <MenuIcon aria-hidden className="size-4.5" />
        Menu
      </button>
    </>
  )
}
