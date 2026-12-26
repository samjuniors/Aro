import { useI18n } from '@/i18n'

/** Settings › Safety › Privacy: this build uploads nothing, and says so. */
export function SharedMetricsSettings() {
  const { t } = useI18n()

  return <p className="text-sm text-(--ui-text-tertiary)">{t.aroPrivacy.uploadsClosed}</p>
}
