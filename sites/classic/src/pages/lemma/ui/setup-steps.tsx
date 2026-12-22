import { REPOSITORY_URL } from "@site/shared/config"
import {
  CHECK_COMMAND,
  LEMMA_FILE,
  PROJECT_FILE,
  filesOf,
} from "@site/shared/lemma"
import type { Lemma } from "@site/shared/lemma"
import type { ReactNode } from "react"

import { CopyField } from "@/shared/ui/copy-field"

const CHECKER_URL = `${REPOSITORY_URL}/blob/main/docs/MAINTAINING.md#pinned-checkout`

type SetupStepsProps = {
  lemma: Lemma
}

// What to do on the given side, what to type on the wanted side. Commands,
// settings and files are the ones `rattle-lemmas show` prints.
export function SetupSteps({ lemma }: SetupStepsProps) {
  const { steps, project, requires } = lemma
  const files = filesOf(lemma)
  if (!steps.length) return null

  return (
    <section aria-labelledby="setup-heading" className="-mt-10 panel">
      <h2 id="setup-heading" className="sr-only">
        How to use it
      </h2>
      <ol className="[counter-reset:step]">
        <Step
          title="Get what it needs"
          note={`Run these next to your ${PROJECT_FILE}. Skip the clone if rattle/ is already at this revision.`}
        >
          <CopyField
            label="setup commands"
            prompt="$"
            text={steps.join("\n")}
          />
          {requires ? <p className="text-status-inferred">{requires}</p> : null}
        </Step>
        <Step
          title="Merge the settings"
          note={`Into ${PROJECT_FILE}, keeping your own entries.`}
        >
          <CopyField
            label="project settings"
            text={JSON.stringify(project, null, 2)}
          />
          {project.axioms ? <Axioms axioms={project.axioms} /> : null}
        </Step>
        <Step
          title={
            files.length > 1 ? "Try a complete file" : "Try the complete file"
          }
          note={`Save as ${LEMMA_FILE} in a project named Consumer, or adapt it to yours.`}
        >
          {files.map((file, index) => (
            <CopyField
              key={file}
              label={
                files.length > 1
                  ? `complete file ${index + 1}`
                  : "complete file"
              }
              text={file}
            />
          ))}
        </Step>
        <Step
          title="Check it"
          note={
            <>
              No AnTT checker yet?{" "}
              <a className="prose-link" href={CHECKER_URL}>
                Build it from the same revision
              </a>
              .
            </>
          }
        >
          <CopyField label="check command" prompt="$" text={CHECK_COMMAND} />
        </Step>
      </ol>
    </section>
  )
}

function Axioms({ axioms }: { axioms: string[] }) {
  return (
    <p className="text-status-inferred">
      This library declares the axioms <code>{axioms.join(", ")}</code>. Review
      them before relying on a result that uses it.
    </p>
  )
}

type StepProps = {
  title: string
  note: ReactNode
  children: ReactNode
}

function Step({ title, note, children }: StepProps) {
  return (
    <li className="axis-grid pb-10 [counter-increment:step] last:pb-0">
      <div className="axis-given pb-3 lg:pb-0">
        <h3 className="text-[18px] leading-tight font-title before:mr-2.5 before:text-brand-text before:content-[counter(step)] max-lg:pt-1.5 lg:pt-2.5">
          {title}
        </h3>
        <p className="mt-1.5 text-muted-foreground">{note}</p>
      </div>
      <div className="axis-wanted flex flex-col gap-2">{children}</div>
    </li>
  )
}
