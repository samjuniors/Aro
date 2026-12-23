import { flipFuses, FuseV1Options, FuseVersion } from '@electron/fuses'

/**
 * Release builds turn off the EnableNodeCliInspectArguments fuse, so Playwright's
 * `_electron.launch` (which drives the app through `--inspect`) waits forever for a
 * debugger that never opens. Flip it back on the binary under test only; shipped
 * builds keep it off.
 */
export async function allowInspect(executable: string): Promise<void> {
  await flipFuses(executable, { version: FuseVersion.V1, [FuseV1Options.EnableNodeCliInspectArguments]: true })
}
