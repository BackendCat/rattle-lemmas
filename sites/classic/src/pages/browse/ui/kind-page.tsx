import { TEST_ID } from "@site/shared/config"
import type { KindModules } from "@site/shared/lemma"
import { Link } from "@tanstack/react-router"

import { KIND_COPY, KindTag } from "@/entities/lemma"
import { PageHeading } from "@/shared/ui/page-heading"

type KindPageProps = {
  list: KindModules
}

export function KindPage({ list }: KindPageProps) {
  const { kind, count, modules } = list

  return (
    <>
      <PageHeading
        title={KIND_COPY[kind].meaning}
        given={
          <Link to="/browse/" className="hover:text-foreground hover:underline">
            Browse
          </Link>
        }
      >
        {KIND_COPY[kind].next}
      </PageHeading>
      <div className="panel">
        <div className="axis-grid gap-y-6 max-lg:block">
          <div className="axis-given flex flex-col items-start gap-3 max-lg:pb-6">
            <KindTag kind={kind} />
            <p className="text-muted-foreground">
              <span className="block text-[24px] font-title text-foreground">
                {count.toLocaleString("en")}
              </span>
              lemmas in {modules.length.toLocaleString("en")}{" "}
              {modules.length === 1 ? "group" : "groups"}
            </p>
          </div>
          <ul className="axis-wanted -mx-2.5 gap-x-6 sm:columns-2">
            {modules.map(({ module, slug, count: members }) => (
              <li
                key={slug}
                data-testid={TEST_ID.BROWSE_MODULE}
                className="break-inside-avoid"
              >
                <Link
                  to="/browse/"
                  search={{ kind, module: slug }}
                  className="flex items-baseline justify-between gap-4 rounded-lg px-2.5 py-1.5 hover:bg-foreground/5"
                >
                  <code className="min-w-0 text-[14px]">{module}</code>
                  <span className="shrink-0 text-muted-foreground">
                    {members}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </>
  )
}
