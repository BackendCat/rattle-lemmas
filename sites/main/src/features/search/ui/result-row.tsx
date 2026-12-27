import { TEST_ID } from "@site/shared/config"
import { lemmaSlug, pageSlug, pasteOf } from "@site/shared/lemma"
import type { SearchResult } from "@site/shared/lemma"
import type { ResultNote } from "@site/shared/search"
import { Link } from "@tanstack/react-router"

import {
  AnttField,
  KIND_COPY,
  LemmaRow,
  ModuleParametersNote,
} from "@/entities/lemma"

interface ResultRowProps {
  id: string
  result: SearchResult
  note: ResultNote
  selected: boolean
  explainParameters: boolean
  onSelect: () => void
}

export function ResultRow({
  id,
  result,
  note,
  selected,
  explainParameters,
  onSelect,
}: ResultRowProps) {
  return (
    <li
      id={id}
      data-testid={TEST_ID.RESULT_ROW}
      data-lemma-id={result.id}
      onMouseEnter={onSelect}
      className="scroll-my-24 pb-2.5"
    >
      <LemmaRow
        exact
        highlighted={selected}
        slug={pageSlug(result)}
        lemma={{ ...result, ...note }}
      >
        <div className="flex flex-col gap-2 pt-2">
          {result.evidence?.warning ? (
            <p className="text-warn">{result.evidence.warning}</p>
          ) : null}
          {result.notice ? (
            <p className="text-soft-foreground">{result.notice}</p>
          ) : null}
          <Paste result={result} explainParameters={explainParameters} />
        </div>
      </LemmaRow>
    </li>
  )
}

type PasteProps = Pick<ResultRowProps, "result" | "explainParameters">

// The one thing to take away.
function Paste({ result, explainParameters }: PasteProps) {
  const { id, kind, renamedFrom, instead, moduleParameters } = result
  const paste = pasteOf(result)
  if (!paste && instead)
    return (
      <p>
        Open{" "}
        <Link
          to="/lemma/$slug/"
          params={{ slug: lemmaSlug(instead.id) }}
          className="font-mono text-[14.5px] prose-link"
        >
          {instead.id}
        </Link>{" "}
        for the complete example and setup.
      </p>
    )
  if (!paste)
    return result.notice ? null : (
      <p className="text-muted-foreground">{KIND_COPY[kind].next}</p>
    )
  return (
    <>
      {renamedFrom ? (
        <p className="text-soft-foreground">
          {renamedFrom} was renamed to {id}.
        </p>
      ) : null}
      {instead ? (
        <p className="text-soft-foreground">
          Import this one instead:{" "}
          <Link
            to="/lemma/$slug/"
            params={{ slug: lemmaSlug(instead.id) }}
            className="font-mono text-[14.5px] prose-link"
          >
            {instead.id}
          </Link>
        </p>
      ) : null}
      <AnttField
        label={paste.isExample ? "complete example" : "import line"}
        text={paste.text}
      />
      {moduleParameters ? (
        <ModuleParametersNote
          parameters={moduleParameters}
          brief={!explainParameters}
        />
      ) : null}
    </>
  )
}
