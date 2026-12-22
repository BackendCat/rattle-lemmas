import { lemmaTitle, readModule } from "@site/shared/lemma"
import type { LemmaKind, ModuleList } from "@site/shared/lemma"
import { DataState, useData } from "@site/shared/react"
import { Link } from "@tanstack/react-router"

import { CheckMark, KindTag, LemmaLink, Sequent } from "@/entities/lemma"
import { NotFoundPage } from "@/pages/not-found"
import { PageHeading } from "@/shared/ui/page-heading"
import { Waiting } from "@/shared/ui/waiting"

type ModulePageProps = {
  kind: LemmaKind
  slug: string
}

export function ModulePage({ kind, slug }: ModulePageProps) {
  const data = useData(`${kind}/${slug}`, () => readModule(kind, slug))
  switch (data.state) {
    case DataState.READY:
      return <ModuleLemmas list={data.value} />
    case DataState.MISSING:
      return <NotFoundPage requested={slug} />
    default:
      return <Waiting failure={"message" in data ? data.message : undefined} />
  }
}

function ModuleLemmas({ list }: { list: ModuleList }) {
  const { kind, module, items } = list

  return (
    <>
      <PageHeading
        title={module}
        given={
          <span className="flex gap-2">
            <Link
              to="/browse/"
              className="hover:text-foreground hover:underline"
            >
              Browse
            </Link>
            <span aria-hidden>/</span>
            <Link
              to="/browse/"
              search={{ kind }}
              className="hover:text-foreground hover:underline"
            >
              {kind}
            </Link>
          </span>
        }
      >
        <span className="flex items-center gap-4">
          <KindTag kind={kind} />
          {items.length} {items.length === 1 ? "lemma" : "lemmas"}
        </span>
      </PageHeading>
      <ul className="panel-rows">
        {items.map((item) => (
          <li key={item.id} className="panel-row">
            <Sequent statement={item.statement}>
              <p className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-2">
                <LemmaLink
                  id={item.id}
                  className="text-[17px] font-semibold prose-link"
                >
                  {lemmaTitle(item)}
                </LemmaLink>
                <CheckMark checked={item.checked} kind={kind} />
              </p>
            </Sequent>
          </li>
        ))}
      </ul>
    </>
  )
}
