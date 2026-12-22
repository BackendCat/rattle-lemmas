import { TEST_ID } from "@site/shared/config"
import { lemmaTitle, pasteOf } from "@site/shared/lemma"
import type { SearchResult } from "@site/shared/lemma"

import {
  CheckMark,
  KIND_COPY,
  KindTag,
  LemmaLink,
  ModuleParametersNote,
  Sequent,
} from "@/entities/lemma"
import { cn } from "@/shared/lib/utils"
import { CopyField } from "@/shared/ui/copy-field"

type ResultRowProps = {
  id: string
  result: SearchResult
  selected: boolean
  explainParameters: boolean
  onSelect: () => void
}

export function ResultRow({
  id,
  result,
  selected,
  explainParameters,
  onSelect,
}: ResultRowProps) {
  const { kind, checked, statement, evidence } = result

  return (
    <li
      id={id}
      data-testid={TEST_ID.RESULT_ROW}
      data-lemma-id={result.id}
      onMouseEnter={onSelect}
      className={cn("scroll-my-24 panel-row", selected && "bg-foreground/5")}
    >
      <Sequent statement={statement}>
        <div className="flex flex-col gap-3 pt-2">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
            <LemmaLink
              id={evidence?.id ?? result.id}
              className="mr-1.5 text-[17px] font-medium prose-link"
            >
              {lemmaTitle(result)}
            </LemmaLink>
            {selected ? (
              <span className="text-[14px] text-muted-foreground max-xl:hidden">
                Enter opens
              </span>
            ) : null}
            <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 lg:ml-auto">
              <KindTag kind={kind} className="lg:order-2 lg:min-w-38" />
              <CheckMark checked={checked} kind={kind} tabular />
            </span>
          </div>
          <Action result={result} explainParameters={explainParameters} />
        </div>
      </Sequent>
    </li>
  )
}

type ActionProps = Pick<ResultRowProps, "result" | "explainParameters">

// The one thing to paste.
function Action({ result, explainParameters }: ActionProps) {
  const { id, kind, renamedFrom, instead, moduleParameters, evidence } = result
  const paste = pasteOf(result)
  if (!paste)
    return (
      <p className="text-muted-foreground">
        <code className="block text-[14px]">{result.id}</code>
        {KIND_COPY[kind].next}
      </p>
    )
  return (
    <div className="flex flex-col gap-2">
      {renamedFrom ? (
        <p>
          {renamedFrom} was renamed to {id}.
        </p>
      ) : null}
      {instead ? (
        <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="font-semibold">Import this one instead</span>
          <LemmaLink id={instead.id} />
        </p>
      ) : null}
      {evidence?.warning ? (
        <p className="text-status-inferred">{evidence.warning}</p>
      ) : null}
      <CopyField
        bare={!paste.isExample}
        label={paste.isExample ? "complete example" : "import line"}
        text={paste.text}
      />
      {moduleParameters ? (
        <ModuleParametersNote
          parameters={moduleParameters}
          brief={!explainParameters}
        />
      ) : null}
    </div>
  )
}
