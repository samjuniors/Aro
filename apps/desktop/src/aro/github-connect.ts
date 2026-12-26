import { atom } from 'nanostores'

import { requestComposerFocus, requestComposerInsert } from '@/app/chat/composer/focus'
import { translateNow } from '@/i18n'
import { dismissNotification, notify, notifyError } from '@/store/notifications'

type GithubAccount = Awaited<ReturnType<NonNullable<Window['hermesDesktop']['githubAccount']>>>
export type GithubRepos = Awaited<ReturnType<NonNullable<Window['hermesDesktop']['githubRepos']>>>

/** The signed-in account's GitHub repositories, kept for the run; null until the picker first asks. */
export const $githubRepos = atom<GithubRepos | null>(null)

/** The GitHub account on this computer; null until asked. */
export const $githubAccount = atom<GithubAccount | null>(null)

export const $githubConnecting = atom(false)

export const GITHUB_TOAST_ID = 'github-connect'
const copy = (key: string, ...args: unknown[]) => translateNow(`aroGithub.${key}`, ...args)

export async function refreshGithubAccount(): Promise<void> {
  const account = await window.hermesDesktop?.githubAccount?.()

  if (account) {
    $githubAccount.set(account)
  }
}

/** `gh`'s browser sign-in: shows the one-time code, opens the page and waits until it is approved. */
export async function browserSignIn(cloud = false): Promise<void> {
  const desktop = window.hermesDesktop
  const { code, url } = await desktop.githubLogin!(cloud)

  notify({
    action: { label: copy('copyCode'), onClick: () => void desktop.writeClipboard(code) },
    durationMs: 0,
    id: GITHUB_TOAST_ID,
    message: copy(cloud ? 'enterCodeCloud' : 'enterCode', code),
    title: copy('connecting')
  })
  await desktop.openExternal(url)
  await desktop.githubLoginDone!()
}

/** Sign in to GitHub in the browser. Shows the one-time code to type there, and says when the account is connected. */
export async function connectGithub(): Promise<void> {
  const desktop = window.hermesDesktop

  if (!desktop?.githubLogin || !desktop.githubLoginDone || $githubConnecting.get()) {
    return
  }

  $githubConnecting.set(true)

  try {
    await refreshGithubAccount()

    if (!$githubAccount.get()?.installed) {
      // The bundled skill installs `gh` and walks through sign-in; the user still presses send.
      requestComposerInsert(`/github ${copy('setupPrompt')}`, { mode: 'prefix' })
      requestComposerFocus()
      notify({ message: copy('needsCli') })

      return
    }

    if (!$githubAccount.get()?.login) {
      await browserSignIn()
      await refreshGithubAccount()
    }

    $githubRepos.set(null)
    dismissNotification(GITHUB_TOAST_ID)
    notify({ kind: 'success', message: copy('connected', $githubAccount.get()?.login ?? '') })
  } catch (error) {
    dismissNotification(GITHUB_TOAST_ID)
    notifyError(error, copy('failed'))
  } finally {
    $githubConnecting.set(false)
  }
}
