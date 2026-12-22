import { lemmaSlug, lemmaTitle } from "@site/shared/lemma"
import type { LemmaSummary } from "@site/shared/lemma"
import { Link } from "@tanstack/react-router"
import type { ReactNode } from "react"

import { cn } from "@/shared/lib/utils"

import { TOPIC_COPY } from "../config/topics"
import { CheckMark } from "./check-mark"
import { KindTag } from "./kind-tag"
import { Statement } from "./statement"
import { TopicTile } from "./topic-tile"

type LemmaRowProps = {
  lemma: Omit<LemmaSummary, "paste">
  // Where the row leads, when not to the page of its id.
  slug?: string
  highlighted?: boolean
  // Stands in the place of the topic and the number of authors.
  lead?: ReactNode
  action?: ReactNode
  children?: ReactNode
}

// One lemma looks the same wherever it is listed.
export function LemmaRow({
  lemma,
  slug = lemmaSlug(lemma.id),
  highlighted = false,
  lead,
  action,
  children,
}: LemmaRowProps) {
  const { module, topic, statement, kind, checked, authors } = lemma
  return (
    <article
      className={cn(
        "grid grid-cols-[2.75rem_minmax(0,1fr)] gap-x-3.5 gap-y-2 surface p-4 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:gap-x-4.5 sm:p-5",
        highlighted && "bg-active [--raised:var(--raised-2)]"
      )}
    >
      {lead ?? <TopicTile topic={topic} />}
      <div className="flex min-w-0 flex-col gap-2">
        <h3 className="flex flex-wrap items-baseline gap-x-2.5 text-[17.5px] leading-snug font-semibold tracking-[-0.012em]">
          <Link
            to="/lemma/$slug/"
            params={{ slug }}
            className="hover:text-brand-text"
          >
            {lemmaTitle(lemma)}
          </Link>
          <span className="text-[14px] font-normal tracking-normal [overflow-wrap:anywhere] text-muted-foreground">
            {module ?? TOPIC_COPY[topic].label}
          </span>
        </h3>
        <Statement statement={statement} />
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <KindTag kind={kind} />
          <CheckMark checked={checked} kind={kind} />
        </div>
        {children}
      </div>
      <div className="flex items-center gap-4 max-sm:col-start-2 sm:min-w-22 sm:flex-col sm:items-end sm:justify-between">
        {authors && !lead ? <Authors count={authors} /> : <span />}
        {action}
      </div>
    </article>
  )
}

function Authors({ count }: { count: number }) {
  return (
    <p
      title="GitHub accounts with their own proof of this statement. Rattle's proof is not counted."
      className="text-[13.5px] text-muted-foreground sm:text-right"
    >
      proved by{" "}
      <span className="text-[17px] font-semibold text-foreground sm:block sm:leading-tight">
        {count}
      </span>{" "}
      {count === 1 ? "author" : "authors"}
    </p>
  )
}
