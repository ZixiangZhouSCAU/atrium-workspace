const { app, BrowserWindow, ipcMain, shell, screen, dialog } = require('electron')
const path = require('node:path')

const { spawn } = require('node:child_process')
const fs = require('node:fs')

const ROOT = path.resolve(__dirname, '..')
let serverUrl
let serverProc = null
let mainWin = null
let isCustomMaximized = false
let restoreBounds = null

const logPath = path.join(app.getPath('userData'), 'logs', 'server.log')
let quitting = false

function fail(error) {
  if (quitting) return
  quitting = true
  dialog.showErrorBox('Atrium 启动或运行失败', error.message + '\n日志：' + logPath)
  app.quit()
}

function ensureServer() {
  const root = app.isPackaged ? process.resourcesPath : ROOT
  const dataDir = path.resolve(process.env.GRADOS_DATA ||
    path.join(app.isPackaged ? app.getPath('userData') : ROOT, 'data'))
  fs.mkdirSync(path.dirname(logPath), { recursive: true })
  const fd = fs.openSync(logPath, 'a')
  try {
    const args = app.isPackaged
      ? [path.join(root, 'server', 'index.cjs')]
      : ['--import', 'tsx', path.join(ROOT, 'server', 'index.ts')]
    serverProc = spawn(process.execPath, args, {
      cwd: root,
      windowsHide: true,
      stdio: ['ignore', fd, fd, 'ipc'],
      env: {
        ...process.env,
        NODE_ENV: app.isPackaged ? 'production' : 'development',
        ELECTRON_RUN_AS_NODE: '1',
        ATRIUM_DESKTOP: '1',
        PORT: '3001',
        GRADOS_DATA: dataDir,
        ATRIUM_DIST_DIR: path.join(root, 'dist'),
      },
    })
  } finally {
    fs.closeSync(fd)
  }

  // Only the child that successfully bound its socket can announce readiness.
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('本地服务启动超时')), 30000)
    serverProc.once('error', fail)
    serverProc.once('exit', (code, signal) => {
      clearTimeout(timer)
      fail(new Error('本地服务意外退出，退出码 ' + (code ?? signal)))
    })
    serverProc.once('message', ({ port }) => {
      clearTimeout(timer)
      serverUrl = 'http://127.0.0.1:' + port
      resolve()
    })
  })
}

function createWindow() {
  const iconPath = fs.existsSync(path.join(__dirname, 'icon.ico'))
    ? path.join(__dirname, 'icon.ico')
    : path.join(__dirname, 'icon.png')

  mainWin = new BrowserWindow({
    show: false,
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

  mainWin.once('ready-to-show', () => mainWin.show())
  mainWin.loadURL(serverUrl).catch(fail)

  mainWin.on('maximize', () => {
    isCustomMaximized = true
    mainWin?.webContents.send('win:maximize-changed', true)
  })
  mainWin.on('unmaximize', () => {
    isCustomMaximized = false
    mainWin?.webContents.send('win:maximize-changed', false)
  })

  mainWin.webContents.setWindowOpenHandler(({ url }) => {
    if (new URL(url).origin !== serverUrl) {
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
    quitting = true
    if (serverProc && !serverProc.killed) {
      try {
        serverProc.kill()
      } catch {}
    }
  })
}
