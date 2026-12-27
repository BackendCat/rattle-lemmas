import { REPOSITORY_URL } from "@site/shared/config"
import {
  CHECK_COMMAND,
  LEMMA_FILE,
  PROJECT_FILE,
  filesOf,
} from "@site/shared/lemma"
import type { Lemma } from "@site/shared/lemma"
import { WrenchIcon } from "lucide-react"
import type { ReactNode } from "react"

import { AnttField } from "@/entities/lemma"
import { CodeLanguage } from "@/shared/lib/code-tokens"
import { CopyField } from "@/shared/ui/copy-field"
import { Panel } from "@/shared/ui/panel"

const CHECKER_URL = `${REPOSITORY_URL}/blob/main/docs/MAINTAINING.md#pinned-checkout`

interface SetupStepsProps {
  lemma: Lemma
}

// Commands, settings and files are the ones `rattle-lemmas show` prints.
export function SetupSteps({ lemma }: SetupStepsProps) {
  const { steps, project, requires } = lemma
  const files = filesOf(lemma)
  if (!steps.length || !files.length) return null

  return (
    <Panel
      title="Set it up"
      icon={WrenchIcon}
      note="The first two steps are once per project."
    >
      <ol className="flex flex-col gap-7 pt-1.5 [counter-reset:step]">
        <Step
          title="Get what it needs"
          note={`Run these next to your ${PROJECT_FILE}. Skip the clone if rattle/ is already at this revision.`}
        >
          <CopyField
            label="setup commands"
            prompt="$"
            language={CodeLanguage.SHELL}
            text={steps.join("\n")}
          />
          {requires ? <p className="text-warn">{requires}</p> : null}
        </Step>
        <Step
          title="Merge the settings"
          note={`Into ${PROJECT_FILE}, keeping your own entries.`}
        >
          <CopyField
            label="project settings"
            language={CodeLanguage.JSON}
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
            <AnttField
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
          <CopyField
            label="check command"
            prompt="$"
            language={CodeLanguage.SHELL}
            text={CHECK_COMMAND}
          />
        </Step>
      </ol>
    </Panel>
  )
}

function Axioms({ axioms }: { axioms: string[] }) {
  return (
    <p className="text-warn">
      This library declares the axioms <code>{axioms.join(", ")}</code>. Review
      them before relying on a result that uses it.
    </p>
  )
}

interface StepProps {
  title: string
  note: ReactNode
  children: ReactNode
}

function Step({ title, note, children }: StepProps) {
  return (
    <li className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-3 [counter-increment:step] before:grid before:size-7 before:place-items-center before:rounded-full before:bg-raised-2 before:text-[14px] before:font-semibold before:content-[counter(step)]">
      <div className="flex min-w-0 flex-col gap-2.5">
        <div className="pt-0.5">
          <h3 className="text-[16px] font-semibold">{title}</h3>
          <p className="text-muted-foreground">{note}</p>
        </div>
        {children}
      </div>
    </li>
  )
}
