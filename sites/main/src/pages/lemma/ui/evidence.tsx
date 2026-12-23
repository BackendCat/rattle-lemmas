import type { Lemma } from "@site/shared/lemma"

import { HandIcon } from "lucide-react"

import { Statement } from "@/entities/lemma"
import { Panel } from "@/shared/ui/panel"

interface EvidenceProps {
  evidence: NonNullable<Lemma["evidence"]>
}

// A record of proofs found in public projects that this lemma answers.
export function Evidence({ evidence }: EvidenceProps) {
  const { id, statement, warning } = evidence
  return (
    <Panel
      title="What people proved by hand"
      icon={HandIcon}
      note={
        <>
          {warning ? null : "This lemma answers it. "}
          The record is <code>{id}</code>.
        </>
      }
    >
      <Statement statement={statement} />
      {warning ? <p className="pt-3 text-warn">{warning}</p> : null}
    </Panel>
  )
}
