import { ChevronDownIcon } from "lucide-react"

import { cn } from "@/shared/lib/utils"

export interface ChoiceOption {
  value: string
  label: string
}

interface ChoiceProps {
  label: string
  value: string
  options: ChoiceOption[]
  // Marks a choice that changes what is shown.
  active?: boolean
  onChange: (value: string) => void
}

// The browser's own list of options under a control of ours.
export function Choice({
  label,
  value,
  options,
  active = false,
  onChange,
}: ChoiceProps) {
  return (
    <span className="relative flex min-w-0">
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={cn(
          "h-9.5 w-full min-w-0 cursor-pointer appearance-none truncate rounded-full bg-raised pr-7 pl-3.5 text-[16px] font-normal text-soft-foreground hover:bg-raised-2 lg:text-[14px] [&_option]:bg-popover [&_option]:text-popover-foreground",
          active &&
            "bg-primary/22 font-medium text-foreground hover:bg-primary/30"
        )}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDownIcon
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-muted-foreground"
      />
    </span>
  )
}
