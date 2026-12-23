import { TEST_ID } from "@site/shared/config"
import { useHydrated } from "@site/shared/react"
import { QueryMode } from "@site/shared/search"

import { cn } from "@/shared/lib/utils"
import { ToggleGroup, ToggleGroupItem } from "@/shared/ui/shadcn/toggle-group"

import { MODE_COPY } from "../config/mode-copy"

interface ModeTabsProps {
  // On the home field the tabs take its colours.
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
        className="gap-0 max-sm:-ml-1"
      >
        {Object.values(QueryMode).map((value) => (
          <ToggleGroupItem
            key={value}
            value={value}
            className={cn(
              "h-9 min-w-0 rounded-full bg-transparent px-2! text-[14px] font-medium hover:bg-transparent sm:px-3.5! sm:text-[14.5px]",
              inked
                ? "text-on-field hover:text-on-field data-[state=on]:bg-on-field/16 data-[state=on]:text-on-field"
                : "text-muted-foreground hover:text-foreground data-[state=on]:bg-lifted data-[state=on]:text-foreground"
            )}
          >
            {MODE_COPY[value].label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <p
        className={cn(
          "pr-2 text-[13.5px] max-xl:hidden",
          inked ? "text-on-field" : "text-muted-foreground"
        )}
      >
        Type <code>{"-> = <= Nat"}</code> for{" "}
        <code>{"\u2192 \u2261 \u2264 \u2115"}</code>
      </p>
    </div>
  )
}
