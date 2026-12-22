import { REPOSITORY_URL } from "@site/shared/config"
import { Link, useRouterState } from "@tanstack/react-router"
import { MenuIcon } from "lucide-react"

import { SECTIONS } from "@/shared/config/sections"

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
            <Icon aria-hidden />
            {label}
          </Link>
        ))}
        <a href={REPOSITORY_URL}>GitHub</a>
      </nav>
      <button
        type="button"
        popoverTarget={LIST_ID}
        className="flex h-11 items-center gap-2 rounded-full bg-card px-4 text-[14.5px] font-medium hover:bg-raised xl:hidden"
      >
        <MenuIcon aria-hidden className="size-4.5" />
        Menu
      </button>
    </>
  )
}
