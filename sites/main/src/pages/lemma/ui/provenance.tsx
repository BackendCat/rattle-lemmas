import { REPOSITORY_URL } from "@site/shared/config"
import {
  LemmaKind,
  isUpstream,
  moduleOf,
  authorsOf,
  shortCommit,
  sourceUrl,
} from "@site/shared/lemma"
import type { Lemma, LemmaSource } from "@site/shared/lemma"
import { Link } from "@tanstack/react-router"
import { ScaleIcon, TriangleAlertIcon } from "lucide-react"

import { SourceLink } from "@/entities/lemma"
import { cn } from "@/shared/lib/utils"

interface ProvenanceProps {
  lemma: Lemma
  gone: ReadonlySet<string>
}

export function Provenance({ lemma, gone }: ProvenanceProps) {
  const { kind, sources, evidence, version } = lemma
  const all = uniqueSources([...sources, ...(evidence?.sources ?? [])])
  const upstream = all.filter(isUpstream)
  const projects = all.filter((source) => !isUpstream(source))
  const file = `src/${moduleOf(lemma)?.split(".").at(-1)}.antt`

  return (
    <div className="flex flex-col gap-4 text-soft-foreground">
      {kind === LemmaKind.LIBRARY ? (
        <p>
          In this library in{" "}
          <a
            className="font-mono text-[14px] prose-link"
            href={`${REPOSITORY_URL}/blob/v${version}/${file}`}
          >
            {file}
          </a>
          .
        </p>
      ) : null}
      {upstream.map((source) => (
        <p key={sourceUrl(source)}>
          In Rattle at{" "}
          <SourceLink
            source={source}
            gone={false}
            className="font-mono text-[14px]"
          />
          .
        </p>
      ))}
      {exampleCredits(lemma).map(({ number, copiedFrom, source }) => (
        <p key={number}>
          Example {number} is adapted from{" "}
          <SourceLink
            source={source}
            gone={gone.has(source.repo)}
            className="font-mono text-[14px]"
          >
            {copiedFrom}
          </SourceLink>
          .
        </p>
      ))}
      {projects.length ? (
        <Projects sources={projects} gone={gone} />
      ) : (
        <p>We have not seen it proved in other projects.</p>
      )}
    </div>
  )
}

// A tactic is its own example, so its source is listed already.
function exampleCredits({ kind, exampleSources }: Lemma) {
  if (kind === LemmaKind.TACTIC) return []
  return exampleSources.flatMap(({ copiedFrom, sources: [source] }, index) =>
    copiedFrom ? [{ number: index + 1, copiedFrom, source }] : []
  )
}

function uniqueSources(sources: LemmaSource[]) {
  return [
    ...new Map(sources.map((source) => [sourceUrl(source), source])).values(),
  ]
}

interface ProjectsProps {
  sources: LemmaSource[]
  gone: ReadonlySet<string>
}

function Projects({ sources, gone }: ProjectsProps) {
  const authors = authorsOf(sources)
  const places = sources.length
  const repositories = new Set(sources.map(({ repo }) => repo.toLowerCase()))
    .size
  return (
    <>
      <p>
        <span className="font-semibold text-foreground">
          Proved by {authors} {authors === 1 ? "author" : "authors"}: {places}{" "}
          {places === 1 ? "place" : "places"} in {repositories}{" "}
          {repositories === 1 ? "repository" : "repositories"}.
        </span>{" "}
        {places > 1 ? "Some of these may be copies of each other." : null}
      </p>
      <ul className="flex flex-col divide-y divide-border">
        {sources.map((source) => (
          <li
            key={sourceUrl(source)}
            className="grid gap-x-6 gap-y-0.5 py-3 first:pt-0 sm:grid-cols-[minmax(0,1fr)_auto]"
          >
            <ProjectLink repo={source.repo} />
            <Licence name={source.licence} />
            <span className="font-mono text-[14px] sm:col-span-2">
              <SourceLink source={source} gone={gone.has(source.repo)} /> at{" "}
              {shortCommit(source.commit)}
              {gone.has(source.repo) ? ", no longer public" : null}
            </span>
          </li>
        ))}
      </ul>
    </>
  )
}

function ProjectLink({ repo }: Pick<LemmaSource, "repo">) {
  const [owner, name] = repo.split("/")
  return (
    <Link
      to="/projects/$owner/$name/"
      params={{ owner, name }}
      className="font-semibold [overflow-wrap:anywhere] text-foreground hover:text-brand-text"
    >
      {repo}
    </Link>
  )
}

interface LicenceProps {
  name: LemmaSource["licence"]
}

// The scales mean a licence, as they do on GitHub. A missing one is the thing
// to notice before copying.
function Licence({ name }: LicenceProps) {
  const Icon = name ? ScaleIcon : TriangleAlertIcon
  return (
    <span
      title={
        name
          ? "Licence of the repository"
          : "We found no licence here. Ask the author before copying."
      }
      className={cn(
        "flex items-center gap-1.5 text-[14px] sm:justify-self-end",
        name ? "text-muted-foreground" : "text-warn"
      )}
    >
      <Icon aria-hidden className="size-3.5 shrink-0" />
      {name ?? "no licence found"}
    </span>
  )
}
