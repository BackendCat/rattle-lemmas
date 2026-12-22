import { SearchIcon } from "lucide-react"

type FilterFieldProps = {
  label: string
  value: string
  onChange: (value: string) => void
}

export function FilterField({ label, value, onChange }: FilterFieldProps) {
  return (
    <label className="flex h-11.5 min-w-60 flex-1 items-center gap-2.5 rounded-full bg-card px-4.5 focus-within:outline-2 focus-within:outline-ring">
      <SearchIcon aria-hidden className="size-4.5 text-muted-foreground" />
      <span className="sr-only">{label}</span>
      <input
        name="filter"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={label}
        spellCheck={false}
        autoComplete="off"
        className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted-foreground focus-visible:outline-none sm:text-[15px]"
      />
    </label>
  )
}
