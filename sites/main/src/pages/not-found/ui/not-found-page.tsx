import { useHydrated } from "@site/shared/react"
import { Link } from "@tanstack/react-router"

import { NOT_FOUND_ICON } from "@/shared/config/sections"
import { Snake } from "@/shared/ui/brand/snake"
import { SectionTile } from "@/shared/ui/section-tile"

type NotFoundPageProps = {
  requested?: string | undefined
}

const FIELD_BUTTON =
  "inline-flex h-11 items-center rounded-full px-5 font-semibold"

export function NotFoundPage({ requested }: NotFoundPageProps) {
  const hydrated = useHydrated()
  return (
    <div className="relative min-h-110 overflow-hidden rounded-[1.75rem] bg-field text-on-field lg:rounded-[2rem]">
      <div className="relative z-1 max-w-[34rem] px-6 py-12 max-sm:pb-60 lg:px-14 lg:py-20">
        <SectionTile icon={NOT_FOUND_ICON} className="mb-6 bg-on-field/12" />
        <h1 className="text-[38px] leading-[1.05] font-title lg:text-[52px]">
          No page here
        </h1>
        <p className="mt-4 text-[17px] text-on-field/90">
          A lemma&apos;s address can change when we move to a newer Rattle.
          Search for its name or statement to find it again.
        </p>
        <code className="mt-4 block min-h-6 text-[14.5px] text-on-field/80">
          {hydrated ? requested : null}
        </code>
        <div className="mt-6 flex flex-wrap gap-2.5">
          <Link
            to="/"
            search={{}}
            className={`${FIELD_BUTTON} bg-snake text-snake-ink hover:bg-snake-belly`}
          >
            Search
          </Link>
          <Link
            to="/browse/"
            className={`${FIELD_BUTTON} bg-on-field/14 hover:bg-on-field/24`}
          >
            Open the catalog
          </Link>
        </div>
      </div>
      <Snake className="absolute right-[-15rem] bottom-[-7rem] w-[28rem] -scale-x-100 lg:right-[-20rem] lg:bottom-[-4rem] lg:w-[42rem]" />
    </div>
  )
}
