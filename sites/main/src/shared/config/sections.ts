import {
  BookOpenIcon,
  BotIcon,
  FolderGit2Icon,
  MapPinOffIcon,
  PaletteIcon,
  RepeatIcon,
} from "lucide-react"

// Every section of the site: its place in the navigation and its icon there
// and in the heading of its pages.
export const SECTIONS = {
  CATALOG: { to: "/browse/", label: "Catalog", icon: BookOpenIcon },
  TOP: { to: "/top/", label: "Top lemmas", icon: RepeatIcon },
  PROJECTS: { to: "/projects/", label: "Projects", icon: FolderGit2Icon },
  AGENTS: { to: "/agents/", label: "For agents", icon: BotIcon },
  DESIGNS: { to: "/designs/", label: "Designs", icon: PaletteIcon },
} as const

export const NOT_FOUND_ICON = MapPinOffIcon
