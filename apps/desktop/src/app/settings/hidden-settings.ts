import type { OverlayNavGroup } from '../overlays/overlay-split-layout'

/**
 * Pages kept out of the Settings menu because they do nothing for a normal local setup.
 * Their routes, links and settings search still work, and the page you are on is always listed.
 * To bring one back, delete its line.
 */
export function hideUnusedSettings(
  groups: OverlayNavGroup[],
  { remoteInUse, screenCapture }: { remoteInUse: boolean; screenCapture: boolean }
): OverlayNavGroup[] {
  const hidden = new Set([
    ...(remoteInUse ? [] : ['gateway']),
    ...(screenCapture ? [] : ['keybinds:screen-capture']),
    'bview:overview',
    'kview:settings'
  ])

  const listed = (link: { active: boolean; id: string }) => link.active || !hidden.has(link.id)

  return groups
    .filter(listed)
    .map(group => (group.children ? { ...group, children: group.children.filter(listed) } : group))
}
