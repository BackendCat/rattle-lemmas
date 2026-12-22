import { BadgeCheckIcon, CircleDashedIcon } from "lucide-react"
import type { LemmaKind } from "@site/shared/lemma"

import { cn } from "@/shared/lib/utils"
import { PILL } from "@/shared/ui/pill"

import { checkCopy } from "../config/check-copy"

type CheckMarkProps = {
  kind: LemmaKind
  checked: boolean
}

export function CheckMark({ kind, checked }: CheckMarkProps) {
  const copy = checkCopy(kind, checked)
  if (!copy) return null
  const Icon = checked ? BadgeCheckIcon : CircleDashedIcon
  return (
    <span
      title={copy.meaning}
      className={cn(
        PILL,
        checked
          ? "bg-checked/14 text-checked"
          : "bg-raised text-soft-foreground"
      )}
    >
      <Icon aria-hidden className="size-3.5" />
      {copy.label}
    </span>
  )
}
