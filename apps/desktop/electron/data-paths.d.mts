export function platformDefaultHermesHome(
  home: string,
  env?: NodeJS.ProcessEnv,
  platform?: NodeJS.Platform,
  pathExists?: (candidate: string) => boolean,
): string

export function resolveDesktopUserData(defaultPath: string, env?: NodeJS.ProcessEnv): string

export interface HermesHomeOptions {
  home: string
  env?: NodeJS.ProcessEnv
  platform?: NodeJS.Platform
  directoryExists?: (directory: string) => boolean
  readWindowsHome?: () => string | null
}

export function resolveDesktopHermesHome(options: HermesHomeOptions): string

export function isForeignHermesHome(
  hermesHome: string | null | undefined,
  pathExists: (target: string) => boolean,
  pathModule?: typeof import('node:path'),
): boolean
