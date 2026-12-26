// OLYQA has one workspace (code). The old Code/Bots switcher went away with Bot
// Mode; the sidebar keeps the brand label it used to show.
export function WorkspaceModeMenu({ variant }: { variant: 'rail' | 'sidebar' | 'titlebar' }) {
  if (variant !== 'sidebar') {
    return null
  }

  return (
    <span className="aro-codex-brand flex min-h-7 items-center px-2 text-aro-md font-medium">
      <svg aria-hidden="true" fill="none" height="20" viewBox="0 0 34 30" width="22">
        <path
          d="M3 27 L17 3 L31 27"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="3.2"
        />
        <path d="M10.5 19 H23.5" stroke="var(--aro-iris)" strokeLinecap="round" strokeWidth="3.2" />
      </svg>
      OLYQA{/* i18n-allow: brand */}
    </span>
  )
}
