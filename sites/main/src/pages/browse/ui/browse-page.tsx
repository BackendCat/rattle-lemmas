import type { KindModules } from "@site/shared/lemma"
import { Link } from "@tanstack/react-router"

import { KIND_COPY } from "@/entities/lemma"
import { CATALOG_ICON } from "@/shared/config/sections"
import { PageHeading } from "@/shared/ui/page-heading"
import { PageTile } from "@/shared/ui/page-tile"
import { Panel } from "@/shared/ui/panel"

interface BrowsePageProps {
  kinds: KindModules[]
}

// The catalog lives on the home page. This list is what is left without
// JavaScript, and what an old link shows for a moment before it moves there.
export function BrowsePage({ kinds }: BrowsePageProps) {
  return (
    <>
      <PageHeading title="Catalog" tile={<PageTile icon={CATALOG_ICON} />}>
        Every lemma we know of, whoever proved it.
      </PageHeading>
      <Panel>
        <ul className="flex flex-col gap-2">
          {kinds.map(({ kind, count }) => (
            <li key={kind}>
              <Link
                to="/browse/$kind/"
                params={{ kind }}
                className="prose-link"
              >
                {KIND_COPY[kind].meaning}, {count.toLocaleString("en")}
              </Link>
            </li>
          ))}
        </ul>
      </Panel>
    </>
  )
}
