import { TEST_ID, UPSTREAM_REPOSITORY_URL } from "@site/shared/config"
import {
  authorsOf,
  definitionTags,
  lemmaTitle,
  moduleOf,
  shortCommit,
  topicOf,
} from "@site/shared/lemma"
import type { Lemma, LemmaSummary } from "@site/shared/lemma"
import { Link } from "@tanstack/react-router"
import { BlocksIcon, InfoIcon, LinkIcon, UsersIcon } from "lucide-react"

import {
  AnttCode,
  CheckMark,
  KIND_COPY,
  KindTag,
  NOT_CHECKED,
  PLAIN_WORDS,
  Statement,
  StatementSize,
  TOPIC_COPY,
  TileSize,
  TopicTile,
  checkCopy,
  drawingOf,
} from "@/entities/lemma"
import { Fold } from "@/shared/ui/fold"
import { PageHeading } from "@/shared/ui/page-heading"
import { Panel } from "@/shared/ui/panel"
import { StickyColumn } from "@/shared/ui/sticky-column"

import { Answer } from "./answer"
import { Drawing } from "./drawing"
import { Evidence } from "./evidence"
import { LookUp } from "./look-up"
import { Provenance } from "./provenance"
import { SetupSteps } from "./setup-steps"

interface LemmaPageProps {
  lemma: Lemma
  // The lemma to use when this one has nothing to import.
  ready?: LemmaSummary
  // Projects that GitHub does not show any more.
  gone: ReadonlySet<string>
}

export function LemmaPage({ lemma, ready, gone }: LemmaPageProps) {
  const { id, kind, checked, uses, sources, evidence, rattleCommit } = lemma
  const module = moduleOf(lemma)
  const topic = topicOf({ module, uses })
  const authors = authorsOf([...sources, ...(evidence?.sources ?? [])])

  const drawing = drawingOf(id)
  const words = PLAIN_WORDS[id]

  return (
    <article className="min-w-0">
      <PageHeading
        title={
          <span data-testid={TEST_ID.LEMMA_TITLE}>{lemmaTitle(lemma)}</span>
        }
        tile={<TopicTile topic={topic} size={TileSize.LARGE} />}
        crumbs={
          <>
            <Link to="/" search={{}}>
              Catalog
            </Link>
            <span aria-hidden>/</span>
            <Link to="/" search={{ topic }}>
              {TOPIC_COPY[topic].label}
            </Link>
            {module ? (
              <>
                <span aria-hidden>/</span>
                <Link to="/" search={{ find: module }}>
                  {module}
                </Link>
              </>
            ) : null}
          </>
        }
      >
        {words ? (
          <p className="pb-3.5 text-[17.5px] text-foreground">{words}</p>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          <KindTag kind={kind} className="bg-lifted" />
          <CheckMark checked={checked} kind={kind} />
          <code className="text-[14px] text-muted-foreground sm:pl-1">
            {id}
          </code>
        </div>
      </PageHeading>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="flex min-w-0 flex-col gap-4">
          {drawing ? <Drawing drawing={drawing} /> : null}
          <Panel>
            <Fold label="Show the whole statement">
              <Statement
                statement={lemma.statement}
                size={StatementSize.HERO}
                source={sources.find(({ repo }) => !gone.has(repo))}
              />
            </Fold>
            <div className="pt-5">
              <Answer lemma={lemma} ready={ready} />
            </div>
          </Panel>
          {evidence ? <Evidence evidence={evidence} /> : null}
          <SetupSteps lemma={lemma} />
          <Panel title="Who proved it" icon={UsersIcon} id="sources">
            <Provenance lemma={lemma} gone={gone} />
          </Panel>
        </div>

        <aside className="h-full min-w-0">
          <StickyColumn className="flex flex-col gap-4">
            <Panel title="In short" icon={InfoIcon}>
              <dl className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-y-3 text-[14.5px] [&_dt]:text-muted-foreground">
                <dt>How to use</dt>
                <dd>{lemma.notice ?? KIND_COPY[kind].next}</dd>
                <dt>Checked</dt>
                <dd>{checkCopy(kind, checked)?.meaning ?? NOT_CHECKED}</dd>
                <dt>Re-proved by</dt>
                <dd>
                  <Authors count={authors} />
                </dd>
                <dt>Rattle</dt>
                <dd className="font-mono text-[13.5px]">
                  <a
                    href={`${UPSTREAM_REPOSITORY_URL}/tree/${rattleCommit}`}
                    className="prose-link"
                  >
                    {shortCommit(rattleCommit)}
                  </a>
                </dd>
              </dl>
            </Panel>
            {uses.length ? (
              <Panel title="Built from" icon={BlocksIcon}>
                <ul aria-label="Definitions" className="flex flex-wrap gap-1.5">
                  {uses.map((name) => (
                    <li key={name}>
                      <Definition name={name} />
                    </li>
                  ))}
                </ul>
              </Panel>
            ) : null}
            <Panel title="Find it again" icon={LinkIcon}>
              <LookUp lemma={lemma} />
            </Panel>
          </StickyColumn>
        </aside>
      </div>
    </article>
  )
}

function Authors({ count }: { count: number }) {
  if (!count) return "nobody we know of"
  return (
    <a href="#sources" className="prose-link">
      {count} {count === 1 ? "author" : "authors"}
    </a>
  )
}

const DEFINITION =
  "block rounded-lg bg-raised px-2.5 py-1 font-mono text-[13px]"

// A function leads to the lemmas that use it; types and signs are in too many.
function Definition({ name }: { name: string }) {
  const [tag] = definitionTags([name])
  if (!tag)
    return (
      <span className={DEFINITION}>
        <AnttCode text={name} />
      </span>
    )
  return (
    <Link
      to="/"
      search={{ q: name, as: "uses" }}
      title={`Lemmas that use ${tag}`}
      className={`${DEFINITION} hover:bg-raised-2`}
    >
      <AnttCode text={name} />
    </Link>
  )
}
