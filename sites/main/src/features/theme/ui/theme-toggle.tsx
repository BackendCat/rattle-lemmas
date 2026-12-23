import { MoonIcon, SunIcon } from "lucide-react"

import { cn } from "@/shared/lib/utils"

import { toggleTheme } from "../model/theme"

const ICON =
  "col-start-1 row-start-1 size-4.5 transition duration-300 motion-reduce:transition-none"

// The icon is the theme you will get. Styles choose it, not state, so the
// prerendered page is right before the script runs.
export function ThemeToggle() {
  return (
    <button
      type="button"
      title="Switch between light and dark"
      aria-label="Switch between light and dark"
      onClick={toggleTheme}
      className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full text-soft-foreground hover:bg-card hover:text-foreground"
    >
      <SunIcon
        aria-hidden
        className={cn(ICON, "scale-0 -rotate-90 dark:scale-100 dark:rotate-0")}
      />
      <MoonIcon
        aria-hidden
        className={cn(ICON, "scale-100 rotate-0 dark:scale-0 dark:rotate-90")}
      />
    </button>
  )
}
