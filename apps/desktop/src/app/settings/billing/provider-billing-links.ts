/**
 * Canonical external provider billing directory for BYOK & local models.
 *
 * Each model provider is billed directly by its own vendor — never by OLYQA.
 * External provider credits are strictly distinct from OLYQA product plans.
 */

export interface ProviderBillingInfo {
  id: string
  label: string
  chargingParty: string
  billingUrl: string | null
  apiKeysUrl: string | null
  isLocal?: boolean
  isThirdPartyManaged?: boolean
  note: string
}

export const BYOK_PROVIDER_BILLING_DIRECTORY: readonly ProviderBillingInfo[] = [
  {
    id: 'openai',
    label: 'OpenAI',
    chargingParty: 'OpenAI',
    billingUrl: 'https://platform.openai.com/settings/organization/billing/overview',
    apiKeysUrl: 'https://platform.openai.com/api-keys',
    note: 'Billed directly by OpenAI via your OpenAI API account.'
  },
  {
    id: 'anthropic',
    label: 'Anthropic',
    chargingParty: 'Anthropic',
    billingUrl: 'https://console.anthropic.com/settings/billing',
    apiKeysUrl: 'https://console.anthropic.com/settings/keys',
    note: 'Billed directly by Anthropic via Anthropic Console.'
  },
  {
    id: 'gemini',
    label: 'Google Gemini',
    chargingParty: 'Google Cloud / AI Studio',
    billingUrl: 'https://aistudio.google.com/spend',
    apiKeysUrl: 'https://aistudio.google.com/app/apikey',
    note: 'Billed directly by Google via AI Studio or Google Cloud Billing.'
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    chargingParty: 'OpenRouter',
    billingUrl: 'https://openrouter.ai/settings/credits',
    apiKeysUrl: 'https://openrouter.ai/keys',
    note: 'Billed directly by OpenRouter across routed upstream models.'
  },
  {
    id: 'local',
    label: 'Local / Compatible Endpoints',
    chargingParty: 'Local hardware (no provider fee)',
    billingUrl: null,
    apiKeysUrl: null,
    isLocal: true,
    note: 'Ollama, LM Studio, vLLM, or self-hosted OpenAI-compatible servers run locally with no OLYQA or cloud fee.'
  }
] as const

export const NOUS_PROVIDER_BILLING_INFO: ProviderBillingInfo = {
  id: 'nous',
  label: 'Nous Portal',
  chargingParty: 'Nous Research (External Provider)',
  billingUrl: 'https://portal.nousresearch.com/billing',
  apiKeysUrl: 'https://portal.nousresearch.com',
  isThirdPartyManaged: true,
  note: 'Optional third-party inference provider billed by Nous Research, not by OLYQA. Nous credits are not OLYQA credits.'
}

export function normalizeProviderId(provider?: string | null): string {
  const raw = String(provider ?? '')
    .trim()
    .toLowerCase()

  if (!raw) {
    return ''
  }

  if (raw.includes('openai') || raw === 'codex') {
    return 'openai'
  }

  if (raw.includes('anthropic') || raw.includes('claude')) {
    return 'anthropic'
  }

  if (raw.includes('gemini') || raw.includes('google')) {
    return 'gemini'
  }

  if (raw.includes('openrouter')) {
    return 'openrouter'
  }

  if (raw === 'nous' || raw.includes('nous')) {
    return 'nous'
  }

  if (raw.includes('ollama') || raw.includes('local') || raw.includes('lmstudio') || raw.includes('vllm')) {
    return 'local'
  }

  return raw
}

export function isNousProviderSelected(provider?: string | null): boolean {
  return normalizeProviderId(provider) === 'nous'
}

export function resolveProviderBillingInfo(provider?: string | null): ProviderBillingInfo | null {
  const normalized = normalizeProviderId(provider)

  if (!normalized) {
    return null
  }

  if (normalized === 'nous') {
    return NOUS_PROVIDER_BILLING_INFO
  }

  return BYOK_PROVIDER_BILLING_DIRECTORY.find(item => item.id === normalized) ?? null
}
