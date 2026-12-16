const { app, BrowserWindow, ipcMain, shell, screen } = require('electron')
const path = require('node:path')
const http = require('node:http')
const { spawn } = require('node:child_process')
const fs = require('node:fs')

const ROOT = path.resolve(__dirname, '..')
const URL = 'http://127.0.0.1:3001'
let serverProc = null
let mainWin = null
let isCustomMaximized = false
let restoreBounds = null

function checkServer() {
  return new Promise((resolve) => {
    const req = http.get(URL + '/api/dashboard', { timeout: 1000 }, (res) => {
      res.resume()
      resolve(res.statusCode === 200)
    })
    req.on('error', () => resolve(false))
    req.on('timeout', () => {
      req.destroy()
      resolve(false)
    })
  })
}

async function ensureServer() {
  if (await checkServer()) return
  const tsxCli = path.join(ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs')
  const entry = path.join(ROOT, 'server', 'index.ts')
  serverProc = spawn('node', [tsxCli, entry], {
    cwd: ROOT,
    windowsHide: true,
    stdio: 'ignore',
  })
  for (let i = 0; i < 60; i++) {
    if (await checkServer()) return
    await new Promise((r) => setTimeout(r, 250))
  }
}

function createWindow() {
  const iconPath = fs.existsSync(path.join(__dirname, 'icon.ico'))
    ? path.join(__dirname, 'icon.ico')
    : path.join(__dirname, 'icon.png')

  mainWin = new BrowserWindow({
    width: 1460,
    height: 920,
    minWidth: 1080,
    minHeight: 700,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    resizable: true,
    minimizable: true,
    maximizable: true,
    hasShadow: false,
    autoHideMenuBar: true,
    icon: iconPath,
    title: 'Atrium — Personal Workspace',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: true,
    },
  })

  mainWin.loadURL(URL)

  mainWin.on('maximize', () => {
    isCustomMaximized = true
    mainWin?.webContents.send('win:maximize-changed', true)
  })
  mainWin.on('unmaximize', () => {
    isCustomMaximized = false
    mainWin?.webContents.send('win:maximize-changed', false)
  })

  mainWin.webContents.setWindowOpenHandler(({ url }) => {
    if (!url.startsWith(URL)) {
      shell.openExternal(url)
      return { action: 'deny' }
    }
    return { action: 'allow' }
  })
}

ipcMain.on('win:minimize', () => {
  if (!mainWin || mainWin.isDestroyed()) return
  mainWin.minimize()
})

ipcMain.on('win:toggle-maximize', () => {
  if (!mainWin || mainWin.isDestroyed()) return
  if (isCustomMaximized || mainWin.isMaximized()) {
    isCustomMaximized = false
    if (mainWin.isMaximized()) mainWin.unmaximize()
    if (restoreBounds) {
      mainWin.setBounds(restoreBounds, true)
    } else {
      mainWin.setSize(1460, 920, true)
      mainWin.center()
    }
    mainWin.webContents.send('win:maximize-changed', false)
  } else {
    restoreBounds = mainWin.getBounds()
    const display = screen.getDisplayMatching(restoreBounds)
    isCustomMaximized = true
    mainWin.setBounds(display.workArea, true)
    mainWin.webContents.send('win:maximize-changed', true)
  }
})

ipcMain.on('win:close', () => {
  if (!mainWin || mainWin.isDestroyed()) return
  mainWin.close()
})

ipcMain.handle('win:is-maximized', () => Boolean(isCustomMaximized || mainWin?.isMaximized()))

ipcMain.handle('win:open-external', async (_e, targetUrl) => {
  if (typeof targetUrl === 'string' && /^(https?:)/i.test(targetUrl)) {
    await shell.openExternal(targetUrl)
    return true
  }
  return false
})

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWin) {
      if (mainWin.isMinimized()) mainWin.restore()
      mainWin.focus()
    }
  })

  app.whenReady().then(async () => {
    await ensureServer()
    createWindow()
  })

  app.on('window-all-closed', () => {
    app.quit()
  })

  app.on('before-quit', () => {
    if (serverProc && !serverProc.killed) {
      try {
        serverProc.kill()
      } catch {}
    }
  })
}
