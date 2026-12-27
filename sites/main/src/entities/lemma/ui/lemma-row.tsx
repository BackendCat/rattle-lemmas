import { LemmaKind, lemmaSlug, lemmaTitle } from "@site/shared/lemma"
import type { LemmaSummary, LemmaTwin } from "@site/shared/lemma"
import { Link } from "@tanstack/react-router"
import { useRef } from "react"
import type { MouseEvent, ReactNode } from "react"

import { cn } from "@/shared/lib/utils"

import { PLAIN_WORDS } from "../config/plain-words"
import { TOPIC_COPY } from "../config/topics"
import { CheckMark } from "./check-mark"
import { KindTag } from "./kind-tag"
import { Statement } from "./statement"
import { TopicTile } from "./topic-tile"

interface LemmaRowProps {
  lemma: Omit<LemmaSummary, "paste" | "tags"> & {
    authorsId?: string
    tags?: string[]
    twins?: LemmaTwin[]
  }
  // Where the row leads, when not to the page of its id.
  slug?: string
  highlighted?: boolean
  // Keeps the whole statement even where plain words are shown.
  exact?: boolean
  // Stands in the place of the topic and the number of authors.
  lead?: ReactNode
  action?: ReactNode
  children?: ReactNode
}

// A list shows how such a statement starts; its page shows the rest.
const LONG_STATEMENT = 320

// One lemma looks the same wherever it is listed.
export function LemmaRow({
  lemma,
  slug = lemmaSlug(lemma.id),
  highlighted = false,
  exact = false,
  lead,
  action,
  children,
}: LemmaRowProps) {
  const { name, module, topic, statement, kind, checked, authors } = lemma
  const { tags = [], twins = [] } = lemma
  const words = PLAIN_WORDS[lemma.id]
  const isCut = !exact && (statement?.length ?? 0) > LONG_STATEMENT
  const link = useRef<HTMLAnchorElement>(null)

  // The whole card opens the lemma. Its own links, buttons and code to copy
  // keep their clicks, and selecting text is not a click.
  function handleClick(event: MouseEvent<HTMLElement>) {
    const target = event.target as HTMLElement
    if (target.closest("a, button, [data-own-clicks]")) return
    if (window.getSelection()?.toString()) return
    const { ctrlKey, metaKey, shiftKey } = event
    link.current?.dispatchEvent(
      new window.MouseEvent("click", {
        bubbles: true,
        cancelable: true,
        ctrlKey,
        metaKey,
        shiftKey,
      })
    )
  }

  return (
    <article
      onClick={handleClick}
      className={cn(
        "group/row grid cursor-pointer grid-cols-[2.75rem_minmax(0,1fr)] gap-x-3.5 gap-y-2 surface p-4 transition-colors sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:gap-x-4.5 sm:p-5",
        highlighted
          ? "bg-primary/10 [--raised:var(--raised-2)] dark:bg-primary/14"
          : "hover:bg-active hover:[--raised:var(--raised-2)]"
      )}
    >
      {lead ?? <TopicTile topic={topic} />}
      <div className="flex min-w-0 flex-col gap-2">
        <h3 className="flex flex-wrap items-baseline gap-x-2.5 text-[17.5px] leading-snug font-semibold tracking-[-0.012em]">
          <Link
            ref={link}
            data-row-link
            to="/lemma/$slug/"
            params={{ slug }}
            className="decoration-2 underline-offset-4 transition-colors lit:text-brand-text lit:underline"
          >
            {lemmaTitle(lemma)}
          </Link>
          <span className="text-[14px] font-normal tracking-normal [overflow-wrap:anywhere] text-muted-foreground">
            {module ?? TOPIC_COPY[topic].label}
          </span>
        </h3>
        {words ? (
          <p className="max-w-[44rem] text-[15.5px] leading-snug text-soft-foreground">
            {words}
          </p>
        ) : null}
        <div className={isCut ? "max-h-30 fade-end" : undefined}>
          <Statement statement={statement} brief={Boolean(words) && !exact} />
        </div>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <KindTag kind={kind} />
          <CheckMark checked={checked} kind={kind} />
          <Twins name={name} twins={twins} />
          <Tags tags={tags} />
        </div>
        {children ? (
          <div data-own-clicks className="cursor-auto">
            {children}
          </div>
        ) : null}
      </div>
      <div className="flex items-center gap-4 max-sm:col-start-2 sm:min-w-22 sm:flex-col sm:items-end sm:justify-between">
        {authors && !lead ? (
          <Authors
            count={authors}
            slug={lemma.authorsId ? lemmaSlug(lemma.authorsId) : slug}
          />
        ) : (
          <span />
        )}
        {action}
      </div>
    </article>
  )
}

const ALSO_IN: Record<LemmaKind, string> = {
  [LemmaKind.TACTIC]: "as a proof to paste",
  [LemmaKind.RATTLE]: "in Rattle",
  [LemmaKind.LIBRARY]: "in this library",
  [LemmaKind.PRIVATE]: "private in Rattle",
  [LemmaKind.LINK_ONLY]: "in a project",
}

interface TwinsProps extends Pick<LemmaSummary, "name"> {
  twins: LemmaTwin[]
}

// Says that the same statement is kept elsewhere, and leads there.
function Twins({ name, twins }: TwinsProps) {
  if (!twins.length) return null
  const [twin, ...rest] = twins
  return (
    <p className="pl-1 text-[13.5px] text-muted-foreground">
      <Link
        to="/lemma/$slug/"
        params={{ slug: lemmaSlug(twin.id) }}
        title={twins.map(({ id }) => id).join("\n")}
        className="hover:text-foreground hover:underline"
      >
        also{" "}
        {twin.name === name ? null : (
          <>
            <code>{twin.name}</code>{" "}
          </>
        )}
        {ALSO_IN[twin.kind]}
        {rest.length ? ` and ${rest.length} more` : ""}
      </Link>
    </p>
  )
}

function Tags({ tags }: Pick<LemmaSummary, "tags">) {
  if (!tags.length) return null
  return (
    <p className="flex flex-wrap gap-x-2.5 pl-1.5 font-mono text-[13px] text-muted-foreground">
      <span className="sr-only">Uses </span>
      {tags.map((tag) => (
        <Link
          key={tag}
          to="/"
          search={{ q: tag, as: "uses" }}
          title={`Lemmas that use ${tag}`}
          className="hover:text-foreground hover:underline"
        >
          #{tag}
        </Link>
      ))}
    </p>
  )
}

interface AuthorsProps {
  count: number
  slug: string
}

function Authors({ count, slug }: AuthorsProps) {
  return (
    <Link
      to="/lemma/$slug/"
      params={{ slug }}
      hash="sources"
      title="GitHub accounts with their own proof of this statement. Rattle's proof is not counted. Opens the list of proofs."
      className="text-[13.5px] text-muted-foreground hover:text-foreground hover:underline sm:text-right"
    >
      <span className="text-[17px] font-semibold text-foreground sm:block sm:leading-tight">
        {count}
      </span>{" "}
      re-proved it
    </Link>
  )
}
