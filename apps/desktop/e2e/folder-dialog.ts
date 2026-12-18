import os from 'node:os'

import type { ElectronApplication } from '@playwright/test'

/**
 * A new task with no project asks for its folder with the native dialog, which
 * nothing answers in a headless run. Answer it with `dir` so specs never block.
 * Specs that pick files install their own stub over this one.
 */
export async function answerFolderDialog(app: ElectronApplication, dir: string | undefined): Promise<void> {
  await app.evaluate(
    ({ dialog }, folder) => {
      ;(dialog as unknown as { showOpenDialog: () => Promise<unknown> }).showOpenDialog = async () => ({
        canceled: false,
        filePaths: [folder]
      })
    },
    dir || os.homedir()
  )
}
