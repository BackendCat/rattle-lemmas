import { TEST_ID } from "@site/shared/config"
import { useHydrated } from "@site/shared/react"
import { QueryMode } from "@site/shared/search"

import { cn } from "@/shared/lib/utils"
import { ToggleGroup, ToggleGroupItem } from "@/shared/ui/shadcn/toggle-group"

import { MODE_COPY } from "../config/mode-copy"

type ModeTabsProps = {
  // On the amber home panel the tabs are drawn in ink.
  inked: boolean
  mode: QueryMode
  onChange: (mode: QueryMode) => void
}

export function ModeTabs({ inked, mode, onChange }: ModeTabsProps) {
  const hydrated = useHydrated()

  function handleChange(value: string) {
    if (value) onChange(value as QueryMode)
  }

  if (!hydrated) return <div className="h-14" />

  return (
    <div className="flex min-h-14 flex-wrap items-center justify-between gap-x-6 gap-y-1">
      <ToggleGroup
        type="single"
        spacing={1}
        value={mode}
        aria-label="Search by"
        onValueChange={handleChange}
        data-testid={TEST_ID.SEARCH_MODE}
        className="-ml-2 gap-0 sm:-ml-3.5 sm:gap-1"
      >
        {Object.values(QueryMode).map((value) => (
          <ToggleGroupItem
            key={value}
            value={value}
            className={cn(
              "h-9 min-w-0 rounded-full bg-transparent px-2! text-[14px] font-medium hover:bg-transparent sm:px-3.5! sm:text-[15px]",
              inked
                ? "text-on-brand hover:text-on-brand data-[state=on]:bg-on-brand data-[state=on]:text-brand"
                : "text-muted-foreground hover:text-foreground data-[state=on]:bg-raised data-[state=on]:text-foreground"
            )}
          >
            {MODE_COPY[value].label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <p
        className={cn(
          "text-[14px] max-sm:hidden lg:max-xl:hidden",
          inked ? "text-on-brand" : "text-muted-foreground"
        )}
      >
        Type <code>{"-> = <= Nat"}</code> for{" "}
        <code>{"\u2192 \u2261 \u2264 \u2115"}</code>
      </p>
    </div>
  )
}
