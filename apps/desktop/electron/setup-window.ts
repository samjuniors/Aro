import { type BrowserWindow, ipcMain, screen } from 'electron'

import { centeredBounds } from './window-growth'

const setupWindows = new WeakSet<BrowserWindow>()

export const isSetupWindowActive = (win: BrowserWindow) => setupWindows.has(win)

export function registerSetupWindow(
  mainWindow: () => BrowserWindow | null,
  enterMaterial: (win: BrowserWindow) => boolean,
  restoreMaterial: (win: BrowserWindow) => void
): void {
  let saved: {
    win: BrowserWindow
    bounds: Electron.Rectangle
    minimum: number[]
    maximized: boolean
    maximizable: boolean
    resizable: boolean
    fullscreen: boolean
    material: boolean
  } | null = null

  const resize = (win: BrowserWindow, width: number, height: number) => {
    const area = screen.getDisplayMatching(win.getBounds()).workArea
    win.setMinimumSize(Math.min(360, area.width), Math.min(500, area.height))
    win.setBounds(centeredBounds(area, Math.min(width, area.width), Math.min(height, area.height)), true)
  }

  ipcMain.handle('hermes:setup-window:enter', event => {
    const win = mainWindow()

    if (
      !win ||
      win.isDestroyed() ||
      event.sender !== win.webContents ||
      event.senderFrame !== win.webContents.mainFrame
    ) {
      return false
    }

    if (saved?.win === win) {
      return saved.material
    }

    setupWindows.add(win)
    saved = {
      win,
      bounds: win.getNormalBounds(),
      minimum: win.getMinimumSize(),
      maximized: win.isMaximized(),
      maximizable: win.isMaximizable(),
      resizable: win.isResizable(),
      fullscreen: win.isFullScreen(),
      material: enterMaterial(win)
    }
    win.once('closed', () => {
      if (saved?.win === win) {
        saved = null
      }
    })

    if (saved.fullscreen) {
      win.setFullScreen(false)
    }

    if (saved.maximized) {
      win.unmaximize()
    }

    resize(win, 600, 530)
    win.setResizable(false)
    win.setMaximizable(false)

    return saved.material
  })

  ipcMain.on('hermes:setup-window', (event, action: unknown) => {
    const win = mainWindow()

    if (
      !win ||
      win.isDestroyed() ||
      event.sender !== win.webContents ||
      event.senderFrame !== win.webContents.mainFrame ||
      saved?.win !== win
    ) {
      return
    }

    if (action === 'grow') {
      win.setResizable(true)
      resize(win, 1200, 800)
      win.setResizable(false)
    } else if (action === 'leave') {
      const previous = saved
      saved = null
      setupWindows.delete(win)
      restoreMaterial(win)
      win.setResizable(previous.resizable)
      win.setMaximizable(previous.maximizable)
      win.setMinimumSize(previous.minimum[0], previous.minimum[1])
      win.setBounds(previous.bounds, true)

      if (previous.maximized) {
        win.maximize()
      }

      if (previous.fullscreen) {
        win.setFullScreen(true)
      }
    }
  })
}
