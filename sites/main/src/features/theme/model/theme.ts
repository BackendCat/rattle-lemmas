import { wipe } from "../lib/snake-wipe"

export const Theme = { LIGHT: "light", DARK: "dark" } as const
export type Theme = (typeof Theme)[keyof typeof Theme]

const STORAGE_KEY = "rattle-lemmas-theme"
const SYSTEM_LIGHT = "(prefers-color-scheme: light)"

// Runs in the head before the first paint, so a kept choice never flashes the
// other theme.
export const THEME_SCRIPT = `try{const choice=localStorage.getItem("${STORAGE_KEY}");if(choice)document.documentElement.dataset.choice=choice}catch{}`

export function toggleTheme() {
  const system = systemTheme()
  const shown = document.documentElement.dataset.choice ?? system
  const next = shown === Theme.DARK ? Theme.LIGHT : Theme.DARK
  // Only a choice that differs from the system is kept. Without one the site
  // follows the system.
  const choice = next === system ? undefined : next
  wipe(() => applyTheme(choice))
  keepTheme(choice)
}

function systemTheme(): Theme {
  return window.matchMedia(SYSTEM_LIGHT).matches ? Theme.LIGHT : Theme.DARK
}

function applyTheme(choice: Theme | undefined) {
  const { dataset } = document.documentElement
  if (choice) dataset.choice = choice
  else delete dataset.choice
}

function keepTheme(choice: Theme | undefined) {
  try {
    if (choice) localStorage.setItem(STORAGE_KEY, choice)
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Where storage is blocked the choice lasts as long as the page.
  }
}
