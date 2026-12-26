import type { OverlayNavGroup } from '../overlays/overlay-split-layout'

interface CredentialNavigationCopy {
  accountsAndProviders: string
  credentials: string
  defaultModel: string
  models: string
}

/** Group destinations only after their route-specific links have been resolved.
 *  Environment credentials and the encrypted vault retain their own handlers. */
export function groupCredentialNavigation(
  groups: OverlayNavGroup[],
  copy: CredentialNavigationCopy
): OverlayNavGroup[] {
  const vault = groups.find(group => group.id === 'vault')
  const model = groups.find(group => group.id === 'config:model')
  const providers = groups.find(group => group.id === 'providers')
  // One "Models" entry: the default-model page leads, provider accounts and keys follow, at the model page's place.
  const mergeModels = Boolean(model && providers)

  return groups
    .filter(group => group.id !== 'vault' || !groups.some(candidate => candidate.id === 'keys'))
    .filter(group => !(mergeModels && group.id === 'providers'))
    .map(group => {
      if (mergeModels && model && providers && group.id === 'config:model') {
        const mainPage = model.children?.find(child => child.id === 'config:model:main')
        const extraModelChildren = (model.children ?? []).filter(child => child !== mainPage)

        return {
          ...providers,
          active: providers.active || model.active,
          children: [
            { ...model, active: mainPage?.active ?? model.active, children: undefined, label: copy.defaultModel },
            ...extraModelChildren,
            ...(providers.children ?? [])
          ],
          gapBefore: model.gapBefore,
          icon: model.icon,
          label: copy.models,
          onSelect: model.onSelect
        }
      }

      if (group.id === 'providers') {
        return { ...group, label: copy.accountsAndProviders }
      }

      if (group.id === 'keys' && vault) {
        return {
          ...group,
          active: group.active || vault.active,
          label: copy.credentials,
          children: [
            ...(group.children ?? []),
            ...(vault.children ?? [vault]).map(child =>
              child.id === 'vault:credentials' ? { ...child, label: vault.label } : child
            )
          ]
        }
      }

      return group
    })
}
