import type { DesktopVersionInfo, RuntimeSource } from '@/global'
import { useI18n } from '@/i18n'
import { distributionLabelKey } from '@/lib/distribution-label'
import { ExternalLink } from '@/lib/external-link'
import { shortVersion } from '@/lib/version-label'

/**
 * Human label for an external build's runtime source: the resolution rung
 * plus the location it resolved from, when there is one.
 */
function runtimeSourceLabel(source: RuntimeSource): string {
  const where = 'root' in source && source.root ? source.root : 'command' in source ? source.command : null

  return where ? `${source.type} (${where})` : source.type
}

/**
 * Shared build-provenance display. Reads from `$desktopVersion`
 * (populated from the build stamp / `hermes:version` IPC), so every
 * surface — the About settings page, the updates overlay — shows the
 * same version, branch, commit, distribution, runtime, and install id
 * from one source of truth.
 */
export function VersionDetails({ version }: { version: DesktopVersionInfo }) {
  const { t } = useI18n()
  const u = t.updates

  const source =
    version.source === 'ci' ? 'CI' : version.source ? version.source[0].toUpperCase() + version.source.slice(1) : null

  // The Distribution row: one resolver owns the label policy — see
  // distribution-label.ts. Nix and Docker are product names, rendered
  // verbatim; every other shape comes from the stamp via i18n.
  const distributionKey = distributionLabelKey(version)

  const distribution =
    version.distribution === 'nix'
      ? 'Nix'
      : version.distribution === 'docker'
        ? 'Docker'
        : distributionKey
          ? u[distributionKey]
          : null

  const runtime =
    version.hermesRuntime?.type === 'embedded'
      ? u.versionDetailsRuntimeEmbedded
      : version.hermesRuntime?.type === 'external' && version.hermesRuntime.source
        ? runtimeSourceLabel(version.hermesRuntime.source)
        : version.hermesRuntime?.type === 'external'
          ? u.versionDetailsRuntimeExternal
          : null

  return (
    <dl className="mt-3 grid gap-2 rounded-panel border border-aro-line-soft bg-aro-well/40 px-3 py-3 font-sans text-aro-sm text-aro-ink">
      <div className="flex justify-between gap-4">
        <dt className="text-aro-ink-3">{u.versionDetailsVersion}</dt>
        <dd className="font-medium text-aro-ink">
          {version.appVersion ? `v${shortVersion(version.appVersion)}` : u.versionUnavailable}
          {version.dirty && <span className="text-warning"> (!)</span>}
        </dd>
      </div>
      {version.commit && (
        <div className="flex justify-between gap-4">
          <dt className="text-aro-ink-3">{u.versionDetailsCommit}</dt>
          <dd className="break-all text-right">
            <ExternalLink
              className="break-all font-aro-mono text-aro-xs text-aro-ink-2 hover:underline"
              href={`https://github.com/NousResearch/hermes-agent/commit/${version.commit}`}
              native
            >
              {version.commit.slice(0, 14)}
            </ExternalLink>
            {version.dirty && <span className="text-warning"> {u.versionDetailsUncommittedChanges}</span>}
          </dd>
        </div>
      )}
      {source && (
        <div className="flex justify-between gap-4">
          <dt className="text-aro-ink-3">{u.versionDetailsBuildOrigin}</dt>
          <dd className="text-aro-ink">
            {source}
            {version.branch && version.branch !== 'main' ? ` (${version.branch})` : ''}
          </dd>
        </div>
      )}
      {distribution && (
        <div className="flex justify-between gap-4">
          <dt className="text-aro-ink-3">{u.versionDetailsDistribution}</dt>
          <dd className="text-aro-ink">{distribution}</dd>
        </div>
      )}
      {runtime && (
        <div className="flex justify-between gap-4">
          <dt className="text-aro-ink-3">{u.versionDetailsRuntime}</dt>
          <dd className="break-all text-right text-aro-ink">{runtime}</dd>
        </div>
      )}
      {version.installId && (
        <div className="flex justify-between gap-4">
          <dt className="text-aro-ink-3">{u.versionDetailsInstallId}</dt>
          <dd className="break-all text-right font-aro-mono text-aro-xs text-aro-ink-2">
            {version.installId} ({version.hermesRoot})
          </dd>
        </div>
      )}
      <div className="border-t border-aro-line-soft pt-2 text-center font-sans text-aro-xs text-aro-ink-3">
        OLYQA Agent by samjuniors · Forked from Hermes Agent under MIT License
      </div>
    </dl>
  )
}
