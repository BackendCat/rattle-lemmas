import { SITE_ORIGIN, USING_URL } from "@site/shared/config"
import { KIND_ORDER, followUp } from "@site/shared/lemma"
import type { Manifest } from "@site/shared/lemma"
import type { ReactNode } from "react"

import { KIND_COPY } from "@/entities/lemma"
import { CopyField } from "@/shared/ui/copy-field"
import { PageHeading } from "@/shared/ui/page-heading"
import { Section } from "@/shared/ui/section"

const LIST_FIELDS = "id, kind, name, checked, statement, imports, examples"

const COMMANDS = [
  {
    caption: "Search by goal, name or definitions",
    text: followUp("find", "(xs : List A) -> length (reverse xs) = length xs"),
  },
  {
    caption: "Imports, project settings, examples and sources of one lemma",
    text: followUp("show", "native.List.length-reverse"),
  },
  {
    caption: "MCP server on stdio, with the tools find_lemma and show_lemma",
    text: followUp("mcp"),
  },
  {
    caption: "Add the server to Claude Code",
    text: `claude mcp add rattle-lemmas -- ${followUp("mcp")}`,
  },
]

const FETCH_SEQUENCE = [
  `base=${SITE_ORIGIN}/api/v1`,
  `curl -fsS "$base/kind/tactic.jsonl" | grep length | head -1 | jq '{id, statement}'`,
  `curl -fsS "$base/lemma/tactic.and-right.json" | jq '{id, examples, project, steps}'`,
].join("\n")

type AgentsPageProps = {
  manifest: Manifest
}

export function AgentsPage({ manifest }: AgentsPageProps) {
  const { kinds, kindBytes } = manifest
  return (
    <div className="flex flex-col gap-14">
      <PageHeading title="For agents">
        The index of rattle-lemmas {manifest.version} as static JSON. Ranked
        search is not an endpoint: use the command line tool or the MCP server,
        or fetch a list and filter it.
      </PageHeading>

      <Section title="With Node 22 or later">
        <div className="flex flex-col gap-4">
          {COMMANDS.map(({ caption, text }) => (
            <CopyField
              key={caption}
              caption={caption}
              label={caption}
              prompt="$"
              text={text}
            />
          ))}
          <a className="self-start font-semibold prose-link" href={USING_URL}>
            Guide and client configuration
          </a>
        </div>
      </Section>

      <Section title="With fetch only" note="Pick a lemma, then fetch it.">
        <div className="flex flex-col gap-4">
          <CopyField
            caption="Overview for language models"
            label="llms.txt link"
            text={`${SITE_ORIGIN}/llms.txt`}
          />
          <CopyField
            caption="A search by text and one lemma, with curl and jq"
            label="fetch commands"
            prompt="$"
            text={FETCH_SEQUENCE}
          />
        </div>
      </Section>

      <Section title="Files" note="Sizes before compression.">
        <ul className="flex flex-col divide-y divide-border">
          <Endpoint
            path="/api/v1/lemma/{slug}.json"
            size="1 to 10 kB"
            what="One lemma, the same as show --json. Its page is /lemma/{slug}/."
          />
          {KIND_ORDER.map((kind) => {
            const path = `/api/v1/kind/${kind}.jsonl`
            return (
              <Endpoint
                key={kind}
                path={<FileLink path={path} />}
                size={formatBytes(kindBytes[kind])}
                what={`${kinds[kind].toLocaleString("en")} lemmas, one JSON object a line. ${KIND_COPY[kind].next}`}
              />
            )
          })}
          <Endpoint
            path={<FileLink path="/api/v1/kinds.json" />}
            size="under 1 kB"
            what="How many lemmas of each kind, the package version and the Rattle revision."
          />
          <Endpoint
            path={<FileLink path="/redirects.json" />}
            size="under 1 kB"
            what="Old slug to new slug, for lemmas that were renamed."
          />
        </ul>
      </Section>

      <Section title="Rules of the JSON">
        <ul className="flex max-w-[44rem] list-[square] flex-col gap-3 pl-4 text-muted-foreground marker:text-brand">
          <li>
            A list row has {LIST_FIELDS}. Where they apply, it also has
            moduleParameters, instead and sources.
          </li>
          <li>
            A slug is the ID when it has only ASCII letters, digits, dot,
            underscore and hyphen. Otherwise other characters become{" "}
            <code>_</code>, then <code>~</code> and 10 hex digits of the
            ID&apos;s SHA-256: <code>native.Bridge.__~915b696d36</code>.
          </li>
          <li>
            A private lemma can name another in <code>instead</code>. Import
            that one.
          </li>
          <li>
            Rattle&apos;s own IDs can change with the Rattle revision. New
            fields may appear.{" "}
            <a className="prose-link" href={`${USING_URL}#results`}>
              What each field means
            </a>
          </li>
        </ul>
      </Section>
    </div>
  )
}

function FileLink({ path }: { path: string }) {
  return (
    <a className="prose-link" href={path}>
      {path}
    </a>
  )
}

type EndpointProps = {
  path: ReactNode
  size: string
  what: string
}

function Endpoint({ path, size, what }: EndpointProps) {
  return (
    <li className="grid gap-x-6 gap-y-1 py-3 first:pt-0 sm:grid-cols-[minmax(0,1fr)_auto]">
      <code>{path}</code>
      <span className="text-muted-foreground">{size}</span>
      <span className="text-muted-foreground sm:col-span-2">{what}</span>
    </li>
  )
}

function formatBytes(bytes: number) {
  return bytes >= 1e6
    ? `${(bytes / 1e6).toFixed(1)} MB`
    : `${Math.ceil(bytes / 1e3)} kB`
}
