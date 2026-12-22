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
  // Bare sits in a row of results, where a panel would outweigh the statement.
  bare?: boolean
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
  bare = false,
  className,
  testId,
}: CopyFieldProps) {
  const hydrated = useHydrated()
  const { state, handleCopy } = useCopy(text)

  return (
    <div
      className={cn(
        "flex min-w-0 flex-col",
        bare ? null : "gap-1.5",
        className
      )}
    >
      {caption ? (
        <span className="text-[14px] text-muted-foreground">{caption}</span>
      ) : null}
      <div
        data-testid={testId}
        className={cn(
          "flex min-w-0 flex-1 items-start gap-2",
          bare ? null : "rounded-xl bg-foreground/6 py-2 pr-2 pl-4"
        )}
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
        {hydrated ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`${BUTTON_TEXT[state]}: ${label}`}
            data-testid={TEST_ID.COPY_BUTTON}
            onClick={handleCopy}
            className="h-8 shrink-0 gap-1.5 rounded-full bg-foreground/8 px-2 text-[13px] font-medium text-foreground hover:bg-foreground/15 sm:min-w-20 sm:px-3 dark:hover:bg-foreground/15"
          >
            <CopyStateIcon state={state} />
            <span aria-live="polite" className="sr-only sm:not-sr-only">
              {BUTTON_TEXT[state]}
            </span>
          </Button>
        ) : null}
      </div>
    </div>
  )
}

function CopyStateIcon({ state }: { state: CopyState }) {
  if (state === CopyState.COPIED)
    return <CheckIcon aria-hidden className="text-status-accepted" />
  if (state === CopyState.FAILED)
    return <TriangleAlertIcon aria-hidden className="text-status-inferred" />
  return <CopyIcon aria-hidden />
}
