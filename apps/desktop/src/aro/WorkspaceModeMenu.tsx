// OLYQA has one workspace (code). The old Code/Bots switcher went away with Bot
// Mode; the sidebar keeps the brand label it used to show.
export function WorkspaceModeMenu({ variant }: { variant: 'rail' | 'sidebar' | 'titlebar' }) {
  if (variant !== 'sidebar') {
    return null
  }

  return <span className="aro-codex-brand flex min-h-7 items-center px-2 text-aro-md font-medium">OLYQA</span> // i18n-allow: brand
}
