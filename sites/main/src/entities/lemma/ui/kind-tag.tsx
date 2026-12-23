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

// A colour means the lemma can be taken into a project, one hue per way. What
// can only be read stays grey, and green is kept for the checked mark.
const KIND_COLOUR: Record<LemmaKind, string> = {
  [LemmaKind.TACTIC]: "text-code-constant",
  [LemmaKind.RATTLE]: "text-code-type",
  [LemmaKind.LIBRARY]: "text-code-definition",
  [LemmaKind.PRIVATE]: "text-muted-foreground",
  [LemmaKind.LINK_ONLY]: "text-muted-foreground",
}

interface KindMarkProps {
  kind: LemmaKind
  className?: string
}

export function KindMark({ kind, className }: KindMarkProps) {
  const Icon = KIND_ICON[kind]
  return (
    <Icon
      aria-hidden
      className={cn(
        "size-4 shrink-0 transition-colors lit:text-brand-text",
        KIND_COLOUR[kind],
        className
      )}
    />
  )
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
