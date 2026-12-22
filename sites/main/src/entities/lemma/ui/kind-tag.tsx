import {
  BoxIcon,
  ClipboardPasteIcon,
  ExternalLinkIcon,
  LibraryBigIcon,
  LockIcon,
} from "lucide-react"
import type { LucideIcon } from "lucide-react"
import { LemmaKind } from "@site/shared/lemma"

import { cn } from "@/shared/lib/utils"
import { PILL } from "@/shared/ui/pill"

import { KIND_COPY } from "../config/kind-copy"

const KIND_ICON: Record<LemmaKind, LucideIcon> = {
  [LemmaKind.TACTIC]: ClipboardPasteIcon,
  [LemmaKind.RATTLE]: BoxIcon,
  [LemmaKind.LIBRARY]: LibraryBigIcon,
  [LemmaKind.PRIVATE]: LockIcon,
  [LemmaKind.LINK_ONLY]: ExternalLinkIcon,
}

type KindMarkProps = {
  kind: LemmaKind
  className?: string
}

export function KindMark({ kind, className }: KindMarkProps) {
  const Icon = KIND_ICON[kind]
  return <Icon aria-hidden className={cn("size-4 shrink-0", className)} />
}

export function KindTag({ kind, className }: KindMarkProps) {
  return (
    <span
      title={KIND_COPY[kind].meaning}
      className={cn(PILL, "bg-raised text-soft-foreground", className)}
    >
      <KindMark kind={kind} className="size-3.5" />
      {kind}
    </span>
  )
}
