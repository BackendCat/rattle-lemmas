import { SITE_ORIGIN, USING_URL } from "@site/shared/config"
import { KIND_ORDER, followUp } from "@site/shared/lemma"
import type { Manifest } from "@site/shared/lemma"
import {
  FileJsonIcon,
  GlobeIcon,
  ListChecksIcon,
  TerminalIcon,
} from "lucide-react"
import type { ReactNode } from "react"

import { KIND_COPY } from "@/entities/lemma"
import { CodeLanguage } from "@/shared/lib/code-tokens"
import { CopyField } from "@/shared/ui/copy-field"
import { PageHeading } from "@/shared/ui/page-heading"
import { PageTile } from "@/shared/ui/page-tile"
import { SECTIONS } from "@/shared/config/sections"
import { Panel } from "@/shared/ui/panel"
import { StickyColumn } from "@/shared/ui/sticky-column"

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
  `curl -fsS "$base/kind/tactic.jsonl" | jq 'select(.id == "tactic.and-right") | {id, statement}'`,
  `curl -fsS "$base/lemma/tactic.and-right.json" | jq '{id, examples, project, steps}'`,
].join("\n")

interface AgentsPageProps {
  manifest: Manifest
}

export function AgentsPage({ manifest }: AgentsPageProps) {
  const { kinds, kindBytes } = manifest
  return (
    <>
      <PageHeading
        title="For agents"
        tile={<PageTile icon={SECTIONS.AGENTS.icon} />}
      >
        Ranked search runs in the command line tool and the MCP server. If your
        agent can only fetch URLs, the whole index is here as JSON.
      </PageHeading>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-4">
          <Panel title="With Node 22 or later" icon={TerminalIcon}>
            <div className="flex flex-col gap-4">
              {COMMANDS.map(({ caption, text }) => (
                <CopyField
                  key={caption}
                  caption={caption}
                  label={caption}
                  prompt="$"
                  language={CodeLanguage.SHELL}
                  text={text}
                />
              ))}
              <p className="text-muted-foreground">
                Add <code>--json</code> to find and show in scripts.{" "}
                <a className="prose-link" href={USING_URL}>
                  Guide and client configuration
                </a>
              </p>
            </div>
          </Panel>

          <Panel
            title="With fetch only"
            icon={GlobeIcon}
            note="Pick a lemma from a list, then fetch how to use it."
          >
            <div className="flex flex-col gap-4">
              <CopyField
                caption="Overview for language models"
                label="llms.txt link"
                text={`${SITE_ORIGIN}/llms.txt`}
              />
              <CopyField
                caption="Look up one lemma by ID with curl and jq"
                label="fetch commands"
                prompt="$"
                language={CodeLanguage.SHELL}
                text={FETCH_SEQUENCE}
              />
            </div>
          </Panel>

          <Panel
            title="Files"
            icon={FileJsonIcon}
            note="Sizes before compression."
          >
            <ul className="flex flex-col divide-y divide-border">
              <Endpoint
                path="/api/v1/lemma/{slug}.json"
                size="varies"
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
          </Panel>
        </div>
        <StickyColumn>
          <Panel title="Rules of the JSON" icon={ListChecksIcon}>
            <ul className="flex max-w-[44rem] list-disc flex-col gap-3 pl-4 text-[14.5px] text-soft-foreground marker:text-muted-foreground">
              <li>
                A list row has {LIST_FIELDS}. Where they apply, it also has
                moduleParameters, notice, instead and sources. Read notice before
                using an import.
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
          </Panel>
        </StickyColumn>
      </div>
    </>
  )
}

function FileLink({ path }: { path: string }) {
  return (
    <a className="prose-link" href={path}>
      {path}
    </a>
  )
}

interface EndpointProps {
  path: ReactNode
  size: string
  what: string
}

function Endpoint({ path, size, what }: EndpointProps) {
  return (
    <li className="grid gap-x-6 gap-y-1 py-3 first:pt-0 sm:grid-cols-[minmax(0,1fr)_auto]">
      <code className="text-[14px]">{path}</code>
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
