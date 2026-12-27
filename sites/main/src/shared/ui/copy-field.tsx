import { TEST_ID } from "@site/shared/config"
import { CopyState, useCopy, useHydrated } from "@site/shared/react"
import {
  CheckIcon,
  ChevronDownIcon,
  CopyIcon,
  TriangleAlertIcon,
} from "lucide-react"
import { useEffect, useId, useRef, useState } from "react"
import type { ReactNode } from "react"

import { CODE_TOKENS } from "@/shared/lib/code-tokens"
import type { CodeLanguage } from "@/shared/lib/code-tokens"
import { CodeText } from "@/shared/ui/code-text"
import { cn } from "@/shared/lib/utils"
import { Button } from "@/shared/ui/shadcn/button"

const BUTTON_TEXT: Record<CopyState, string> = {
  [CopyState.IDLE]: "Copy",
  [CopyState.COPIED]: "Copied",
  [CopyState.FAILED]: "Select and copy",
}

interface CopyFieldProps {
  text: string
  language?: CodeLanguage
  // The same text already coloured, for a language this layer does not know.
  code?: ReactNode
  label: string
  caption?: string
  loud?: boolean
  prompt?: string
  className?: string
  testId?: string
}

// Code with its copy button. The prompt is outside the selectable text, and
// the button appears only once it can work.
export function CopyField({
  text,
  language,
  code = <Code text={text} language={language} />,
  label,
  caption,
  loud = false,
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
          {code}
        </code>
        <CopyButton text={text} label={label} loud={loud} />
      </div>
    </div>
  )
}

interface CodeProps {
  text: string
  language: CodeLanguage | undefined
}

function Code({ text, language }: CodeProps) {
  if (!language) return text
  return <CodeText tokens={CODE_TOKENS[language](text)} />
}

interface CopyLineProps {
  text: string
  language?: CodeLanguage
  code?: ReactNode
  title: string
}

// For narrow columns: one line under its title. What does not fit fades out and
// opens in place, by the arrow or by the line itself. Copying always takes all.
export function CopyLine({
  text,
  title,
  language,
  code = <Code text={text} language={language} />,
}: CopyLineProps) {
  const line = useRef<HTMLElement>(null)
  const codeId = useId()
  const [overflows, setOverflows] = useState(false)
  const [open, setOpen] = useState(false)
  const cut = overflows && !open

  useEffect(() => {
    if (open || !line.current) return
    const observer = new ResizeObserver(([{ target }]) =>
      setOverflows(target.scrollWidth > target.clientWidth)
    )
    observer.observe(line.current)
    return () => observer.disconnect()
  }, [open, text])

  return (
    <div className="min-w-0">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[14.5px]">{title}</p>
        <span className="-my-1 -mr-2 flex">
          {overflows ? (
            <button
              type="button"
              title={open ? "Show one line" : "Show all of it"}
              aria-label={`${open ? "Show one line" : "Show all"}: ${title}`}
              aria-expanded={open}
              aria-controls={codeId}
              onClick={() => setOpen(!open)}
              className="grid size-8 place-items-center rounded-full text-muted-foreground hover:bg-raised-2 hover:text-foreground"
            >
              <ChevronDownIcon
                aria-hidden
                className={cn(
                  "size-4 transition-transform motion-reduce:transition-none",
                  open && "rotate-180"
                )}
              />
            </button>
          ) : null}
          <CopyButton text={text} label={title} />
        </span>
      </div>
      <code
        ref={line}
        id={codeId}
        onClick={cut ? () => setOpen(true) : undefined}
        className={cn(
          "block text-[13px] text-muted-foreground",
          open
            ? "max-h-60 [scrollbar-width:thin] overflow-y-auto pt-0.5 leading-6 [overflow-wrap:anywhere] whitespace-pre-wrap"
            : "overflow-hidden whitespace-pre",
          cut &&
            "cursor-pointer [mask-image:linear-gradient(to_right,black_calc(100%-3rem),transparent)]"
        )}
      >
        {code}
      </code>
    </div>
  )
}

interface CopyButtonProps {
  onFailure?: (text: string) => void
  text: string
  label: string
  // The one main action of a page says its name; every other copy is an icon.
  loud?: boolean
}

export function CopyButton({
  text,
  label,
  loud = false,
  onFailure,
}: CopyButtonProps) {
  const hydrated = useHydrated()
  const { state, handleCopy } = useCopy(text, onFailure)
  if (!hydrated) return null

  // A failure needs its words wherever it happens.
  const spelled = loud || state === CopyState.FAILED
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      title={`Copy ${label}`}
      aria-label={`${BUTTON_TEXT[state]}: ${label}`}
      data-testid={TEST_ID.COPY_BUTTON}
      onClick={handleCopy}
      className={cn(
        "h-8 min-w-8 shrink-0 gap-1.5 rounded-full px-2 text-[13px] font-medium",
        loud
          ? "bg-primary px-3.5 text-primary-foreground hover:bg-primary/85 hover:text-primary-foreground dark:hover:bg-primary/85"
          : "text-muted-foreground hover:bg-raised-2 hover:text-foreground dark:hover:bg-raised-2"
      )}
    >
      <CopyStateIcon state={state} />
      <span aria-live="polite" className={spelled ? undefined : "sr-only"}>
        {BUTTON_TEXT[state]}
      </span>
    </Button>
  )
}

function CopyStateIcon({ state }: { state: CopyState }) {
  if (state === CopyState.COPIED)
    return (
      <CheckIcon aria-hidden className="not-in-[.bg-primary]:text-checked" />
    )
  if (state === CopyState.FAILED)
    return <TriangleAlertIcon aria-hidden className="text-warn" />
  return <CopyIcon aria-hidden />
}
