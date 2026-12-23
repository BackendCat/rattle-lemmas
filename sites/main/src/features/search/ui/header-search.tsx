import { useSlashFocus } from "@site/shared/react"
import { useNavigate } from "@tanstack/react-router"
import { SearchIcon } from "lucide-react"
import { useRef } from "react"
import type { FormEvent } from "react"

// A plain GET form, so it works before hydration and without JavaScript.
export function HeaderSearch() {
  const navigate = useNavigate()
  const inputRef = useRef<HTMLInputElement>(null)

  useSlashFocus(inputRef)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = inputRef.current?.value.trim()
    if (text) navigate({ to: "/", search: { q: text } })
  }

  return (
    <form
      action={import.meta.env.BASE_URL}
      method="get"
      role="search"
      onSubmit={handleSubmit}
      className="flex h-10 w-full items-center gap-2.5 rounded-full bg-card px-4 focus-within:outline-2 focus-within:outline-ring"
    >
      <SearchIcon
        aria-hidden
        className="size-4 shrink-0 text-muted-foreground"
      />
      <label htmlFor="header-search" className="sr-only">
        Search lemmas
      </label>
      <input
        id="header-search"
        ref={inputRef}
        name="q"
        placeholder="Search lemmas"
        spellCheck={false}
        autoComplete="off"
        className="peer min-w-0 flex-1 bg-transparent font-mono text-[14px] outline-none placeholder:font-sans placeholder:text-muted-foreground focus-visible:outline-none"
      />
      <kbd
        title="Press / to search"
        className="grid size-6 place-items-center rounded-md bg-raised font-mono text-[13px] text-muted-foreground peer-focus:hidden peer-[:not(:placeholder-shown)]:hidden"
      >
        /
      </kbd>
    </form>
  )
}
