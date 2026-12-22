import { CheckIcon, CopyIcon, TriangleAlertIcon } from "lucide-react"

import { TEST_ID } from "@site/shared/config"
import { CopyState, useCopy, useHydrated } from "@site/shared/react"
import { cn } from "@/shared/lib/utils"
import { Button } from "@/shared/ui/shadcn/button"

const BUTTON_TEXT: Record<CopyState, string> = {
  [CopyState.IDLE]: "Copy",
  [CopyState.COPIED]: "Copied",
  [CopyState.FAILED]: "Select and copy",
}

type CopyFieldProps = {
  text: string
  label: string
  caption?: string
  prompt?: string
  className?: string
  testId?: string
}

// Code with its copy button. The prompt is outside the selectable text, and
// the button appears only once it can work.
export function CopyField({
  text,
  label,
  caption,
  prompt,
  className,
  testId,
}: CopyFieldProps) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      {caption ? (
        <span className="text-[14px] text-muted-foreground">{caption}</span>
      ) : null}
      <div
        data-testid={testId}
        className="flex min-w-0 flex-1 items-start gap-2 rounded-xl bg-background py-2 pr-2 pl-4"
      >
        {prompt ? (
          <span
            aria-hidden
            className="py-1 font-mono text-[14px] leading-6 text-muted-foreground select-none"
          >
            {prompt}
          </span>
        ) : null}
        <code className="min-w-0 flex-1 py-1 text-[13px] leading-6 whitespace-pre-wrap sm:text-[14px]">
          {text}
        </code>
        <CopyButton text={text} label={label} />
      </div>
    </div>
  )
}

type CopyLineProps = {
  text: string
  title: string
}

// For narrow columns: one line of the text, all of it on the button.
export function CopyLine({ text, title }: CopyLineProps) {
  return (
    <div className="flex items-center gap-3">
      <div className="min-w-0 flex-1">
        <p className="text-[14.5px]">{title}</p>
        <code
          title={text}
          className="block truncate text-[13px] text-muted-foreground"
        >
          {text}
        </code>
      </div>
      <CopyButton text={text} label={title} />
    </div>
  )
}

type CopyButtonProps = {
  text: string
  label: string
}

export function CopyButton({ text, label }: CopyButtonProps) {
  const hydrated = useHydrated()
  const { state, handleCopy } = useCopy(text)
  if (!hydrated) return null

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      aria-label={`${BUTTON_TEXT[state]}: ${label}`}
      data-testid={TEST_ID.COPY_BUTTON}
      onClick={handleCopy}
      className="h-8 shrink-0 gap-1.5 rounded-full bg-raised px-2 text-[13px] font-medium text-foreground hover:bg-raised-2 sm:min-w-20 sm:px-3 dark:hover:bg-raised-2"
    >
      <CopyStateIcon state={state} />
      <span aria-live="polite" className="sr-only sm:not-sr-only">
        {BUTTON_TEXT[state]}
      </span>
    </Button>
  )
}

function CopyStateIcon({ state }: { state: CopyState }) {
  if (state === CopyState.COPIED)
    return <CheckIcon aria-hidden className="text-checked" />
  if (state === CopyState.FAILED)
    return <TriangleAlertIcon aria-hidden className="text-warn" />
  return <CopyIcon aria-hidden />
}
