import type { ModuleList } from "@site/shared/lemma"
import { Topic } from "@site/shared/lemma"
import { Link } from "@tanstack/react-router"

import {
  KIND_COPY,
  KindTag,
  LemmaRow,
  TileSize,
  TopicTile,
} from "@/entities/lemma"
import { PageHeading } from "@/shared/ui/page-heading"

type ModulePageProps = {
  list: ModuleList
}

export function ModulePage({ list }: ModulePageProps) {
  const { kind, module, items } = list

  return (
    <>
      <PageHeading
        title={module}
        tile={
          <TopicTile
            topic={items.at(0)?.topic ?? Topic.OTHER}
            size={TileSize.LARGE}
          />
        }
        crumbs={
          <>
            <Link to="/browse/">Catalog</Link>
            <span aria-hidden>/</span>
            <Link to="/browse/$kind/" params={{ kind }}>
              {KIND_COPY[kind].meaning}
            </Link>
          </>
        }
      >
        <span className="flex items-center gap-3">
          <KindTag kind={kind} />
          {items.length} {items.length === 1 ? "lemma" : "lemmas"}
        </span>
      </PageHeading>
      <ul className="flex flex-col gap-2.5">
        {items.map((item) => (
          <li key={item.id}>
            <LemmaRow lemma={item} />
          </li>
        ))}
      </ul>
    </>
  )
}
