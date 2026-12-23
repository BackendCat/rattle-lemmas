import { TEST_ID } from "@site/shared/config"
import type { KindModules } from "@site/shared/lemma"
import { Link } from "@tanstack/react-router"

import { KIND_COPY, KindTag } from "@/entities/lemma"
import { CATALOG_ICON } from "@/shared/config/sections"
import { PageHeading } from "@/shared/ui/page-heading"
import { PageTile } from "@/shared/ui/page-tile"
import { Panel } from "@/shared/ui/panel"

interface KindPageProps {
  list: KindModules
}

export function KindPage({ list }: KindPageProps) {
  const { kind, count, modules } = list

  return (
    <>
      <PageHeading
        title={KIND_COPY[kind].meaning}
        tile={<PageTile icon={CATALOG_ICON} />}
        crumbs={<Link to="/">Catalog</Link>}
      >
        {KIND_COPY[kind].next}
      </PageHeading>
      <Panel>
        <p className="flex flex-wrap items-center gap-3 pb-4 text-soft-foreground">
          <KindTag kind={kind} />
          {count.toLocaleString("en")} lemmas in{" "}
          {modules.length.toLocaleString("en")}{" "}
          {modules.length === 1 ? "list" : "modules"}
        </p>
        <ul className="-mx-2.5 gap-x-6 sm:columns-2 lg:columns-3">
          {modules.map(({ module, slug, count: members }) => (
            <li
              key={slug}
              data-testid={TEST_ID.BROWSE_MODULE}
              className="group/row break-inside-avoid"
            >
              <Link
                data-row-link
                to="/browse/$kind/$module/"
                params={{ kind, module: slug }}
                className="flex items-baseline justify-between gap-4 rounded-lg px-2.5 py-1.5 hover:bg-raised"
              >
                <code className="min-w-0 text-[13.5px] transition-colors lit:text-brand-text">
                  {module}
                </code>
                <span className="shrink-0 text-[14px] text-muted-foreground">
                  {members}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Panel>
    </>
  )
}
