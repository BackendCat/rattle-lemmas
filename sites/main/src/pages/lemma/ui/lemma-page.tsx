import { TEST_ID } from "@site/shared/config"
import {
  authorsOf,
  lemmaTitle,
  moduleOf,
  shortCommit,
  topicOf,
} from "@site/shared/lemma"
import type { Lemma } from "@site/shared/lemma"
import { Link } from "@tanstack/react-router"

import {
  CheckMark,
  KIND_COPY,
  KindTag,
  NOT_CHECKED,
  Sequent,
  TOPIC_COPY,
  TileSize,
  TopicTile,
  checkCopy,
} from "@/entities/lemma"
import { PageHeading } from "@/shared/ui/page-heading"
import { Panel } from "@/shared/ui/panel"

import { Answer } from "./answer"
import { Evidence } from "./evidence"
import { LookUp } from "./look-up"
import { Provenance } from "./provenance"
import { SetupSteps } from "./setup-steps"

type LemmaPageProps = {
  lemma: Lemma
  slug: string
}

export function LemmaPage({ lemma, slug }: LemmaPageProps) {
  const { id, kind, checked, uses, sources, evidence, rattle } = lemma
  const module = moduleOf(lemma)
  const topic = topicOf({ module, uses })
  const authors = authorsOf([...sources, ...(evidence?.sources ?? [])])

  return (
    <article className="min-w-0">
      <PageHeading
        title={
          <span data-testid={TEST_ID.LEMMA_TITLE}>{lemmaTitle(lemma)}</span>
        }
        tile={<TopicTile topic={topic} size={TileSize.LARGE} />}
        crumbs={
          <>
            <Link to="/browse/" search={{}}>
              Catalog
            </Link>
            <span aria-hidden>/</span>
            <Link to="/browse/" search={{ topic }}>
              {TOPIC_COPY[topic].label}
            </Link>
            {module ? (
              <>
                <span aria-hidden>/</span>
                <Link to="/browse/" search={{ find: module }}>
                  {module}
                </Link>
              </>
            ) : null}
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <KindTag kind={kind} />
          <CheckMark checked={checked} kind={kind} />
          <code className="text-[14px] text-muted-foreground sm:pl-1">
            {id}
          </code>
        </div>
      </PageHeading>

      <Sequent statement={lemma.statement} source={sources.at(0)} />

      <div className="grid items-start gap-4 pt-4 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="flex min-w-0 flex-col gap-4">
          <Panel>
            <Answer lemma={lemma} />
          </Panel>
          {evidence ? <Evidence evidence={evidence} /> : null}
          <SetupSteps lemma={lemma} />
          <Panel title="Who proved it" id="sources">
            <Provenance lemma={lemma} />
          </Panel>
        </div>

        <aside className="flex min-w-0 flex-col gap-4">
          <Panel title="In short">
            <dl className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-y-3 text-[14.5px] [&_dt]:text-muted-foreground">
              <dt>How to use</dt>
              <dd>{KIND_COPY[kind].next}</dd>
              <dt>Checked</dt>
              <dd>{checkCopy(kind, checked)?.meaning ?? NOT_CHECKED}</dd>
              <dt>Proved by</dt>
              <dd>{authorsText(authors)}</dd>
              <dt>Rattle</dt>
              <dd className="font-mono text-[13.5px]">{shortCommit(rattle)}</dd>
            </dl>
          </Panel>
          {uses.length ? (
            <Panel title="Built from">
              <ul aria-label="Definitions" className="flex flex-wrap gap-1.5">
                {uses.map((name) => (
                  <li
                    key={name}
                    className="rounded-lg bg-raised px-2.5 py-1 font-mono text-[13px]"
                  >
                    {name}
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}
          <Panel title="Find it again">
            <LookUp lemma={lemma} slug={slug} />
          </Panel>
        </aside>
      </div>
    </article>
  )
}

function authorsText(count: number) {
  if (!count) return "Nobody we know of in a project of their own"
  return `${count} ${count === 1 ? "author" : "authors"} in their own projects`
}
