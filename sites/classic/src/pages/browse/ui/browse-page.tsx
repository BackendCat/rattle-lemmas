import type { KindModules } from "@site/shared/lemma"
import { Link } from "@tanstack/react-router"

import { KIND_COPY, KindTag } from "@/entities/lemma"
import { PageHeading } from "@/shared/ui/page-heading"

type BrowsePageProps = {
  kinds: KindModules[]
}

export function BrowsePage({ kinds }: BrowsePageProps) {
  return (
    <>
      <PageHeading title="Browse">
        Every lemma, by what you can do with it.
      </PageHeading>
      <ul className="panel-rows">
        {kinds.map(({ kind, count, modules }) => (
          <li key={kind}>
            <Link
              to="/browse/"
              search={{ kind }}
              className="block panel-row hover:bg-foreground/5"
            >
              <span className="axis-grid items-center gap-y-2">
                <span className="axis-given text-[24px] leading-none font-title lg:text-right">
                  {count.toLocaleString("en")}
                </span>
                <span className="axis-wanted flex flex-wrap items-center gap-x-4 gap-y-2">
                  <span className="text-[17px] font-medium lg:min-w-72">
                    {KIND_COPY[kind].meaning}
                  </span>
                  <KindTag kind={kind} />
                  <span className="text-muted-foreground lg:ml-auto">
                    {modules.length.toLocaleString("en")}{" "}
                    {modules.length === 1 ? "group" : "groups"}
                  </span>
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}
