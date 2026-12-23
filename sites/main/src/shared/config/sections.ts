import { SnakeHead } from "@/shared/ui/logo-mark"
import {
  BookOpenIcon,
  BotIcon,
  FolderGit2Icon,
  PaletteIcon,
  RepeatIcon,
} from "lucide-react"

// Every section of the site: its place in the navigation and its icon there
// and in the heading of its pages. The catalog is the home page, so the logo
// leads to it.
export const SECTIONS = {
  ABOUT: { to: "/about/", label: "About", icon: SnakeHead },
  TOP: { to: "/top/", label: "Top lemmas", icon: RepeatIcon },
  PROJECTS: { to: "/projects/", label: "Projects", icon: FolderGit2Icon },
  AGENTS: { to: "/agents/", label: "For agents", icon: BotIcon },
  DESIGNS: { to: "/designs/", label: "Designs", icon: PaletteIcon },
} as const

export const CATALOG_ICON = BookOpenIcon
