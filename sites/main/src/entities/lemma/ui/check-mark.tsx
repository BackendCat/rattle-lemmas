import { BadgeCheckIcon, CircleCheckIcon } from "lucide-react"
import type { LemmaKind } from "@site/shared/lemma"

import { cn } from "@/shared/lib/utils"
import { PILL } from "@/shared/ui/pill"

import { checkCopy } from "../config/check-copy"
import type { CheckCopy } from "../config/check-copy"

interface CheckMarkProps {
  kind: LemmaKind
  checked: boolean
}

export function CheckMark({ kind, checked }: CheckMarkProps) {
  const copy = checkCopy(kind, checked)
  return copy ? <CheckLabel copy={copy} /> : null
}

export function CheckLabel({ copy }: { copy: CheckCopy }) {
  const { checked, label, meaning } = copy
  const Icon = checked ? BadgeCheckIcon : CircleCheckIcon
  return (
    <span
      title={meaning}
      className={cn(
        PILL,
        checked
          ? "bg-checked/14 text-checked"
          : "bg-raised text-soft-foreground"
      )}
    >
      <Icon aria-hidden className="size-3.5" />
      {label}
    </span>
  )
}
