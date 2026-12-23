import { SearchIcon } from "lucide-react"
import { useState } from "react"

interface FilterFieldProps {
  label: string
  value: string
  onChange: (value: string) => void
}

export function FilterField({ label, value, onChange }: FilterFieldProps) {
  // An address follows the typing a moment later, and React would put its
  // older text back into the field.
  const [typed, setTyped] = useState(value)
  const [known, setKnown] = useState(value)
  if (known !== value) {
    setKnown(value)
    setTyped(value)
  }

  function handleChange(text: string) {
    setTyped(text)
    onChange(text)
  }

  return (
    <label className="flex h-9.5 w-full min-w-0 items-center gap-2 rounded-full bg-raised px-3.5 focus-within:outline-2 focus-within:outline-ring">
      <SearchIcon
        aria-hidden
        className="size-4 shrink-0 text-muted-foreground"
      />
      <span className="sr-only">{label}</span>
      <input
        name="filter"
        value={typed}
        onChange={(event) => handleChange(event.target.value)}
        placeholder={label}
        spellCheck={false}
        autoComplete="off"
        className="h-full min-w-0 flex-1 bg-transparent text-[16px] font-normal outline-none placeholder:text-muted-foreground focus-visible:outline-none lg:text-[14px]"
      />
    </label>
  )
}
