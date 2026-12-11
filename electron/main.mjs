// Agent Observatory のデスクトップアプリ（Electron）。
// ビルド済みの Nuxt サーバーを、アプリの中で 127.0.0.1 の空きポートに起動し、そのページをウィンドウに表示する。
import { app, BrowserWindow, clipboard, dialog, Menu, shell } from 'electron'
import { createServer } from 'node:net'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { fetchLatestTag, updateNotice } from './update-check.mjs'

const REPO = 'noriyuki-shimizu/agent-observatory'
const UPGRADE_COMMAND = 'brew update && brew upgrade --cask agent-observatory'
const here = dirname(fileURLToPath(import.meta.url))
// 配布版は Resources/output、開発中（electron .）はビルド済みの .output を使う
const serverEntry = app.isPackaged ? join(process.resourcesPath, 'output', 'server', 'index.mjs') : join(here, '..', '.output', 'server', 'index.mjs')

let win = null

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer()
    probe.once('error', reject)
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address()
      probe.close(() => resolve(port))
    })
  })
}

async function startServer() {
  const port = await freePort()
  process.env.NITRO_PORT = String(port)
  process.env.NITRO_HOST = '127.0.0.1'
  await import(pathToFileURL(serverEntry).href)
  const url = `http://localhost:${port}`
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(url, { signal: AbortSignal.timeout(1000) })).ok) return url
    } catch {
      // まだ起動中
    }
    await new Promise((r) => setTimeout(r, 200))
  }
  throw new Error('サーバーが起動しませんでした')
}

function createWindow(url) {
  win = new BrowserWindow({ width: 1280, height: 860, minWidth: 900, minHeight: 600, backgroundColor: '#0f1218', title: 'Agent Observatory', webPreferences: { contextIsolation: true, sandbox: true } })
  const origin = new URL(url).origin
  // ウィンドウの中では、このアプリのページだけを開く。外部のリンクは、既定のブラウザで開く
  const openOutside = (target) => {
    if (/^https?:\/\//.test(target)) shell.openExternal(target)
  }
  win.webContents.setWindowOpenHandler(({ url: target }) => {
    openOutside(target)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (event, target) => {
    if (new URL(target).origin !== origin) {
      event.preventDefault()
      openOutside(target)
    }
  })
  win.on('closed', () => {
    win = null
  })
  win.loadURL(url)
}

async function notifyUpdate() {
  const notice = updateNotice(app.getVersion(), await fetchLatestTag(REPO))
  if (!notice || !win) return
  const { response } = await dialog.showMessageBox(win, { type: 'info', message: '新しい版があります', detail: notice, buttons: ['コマンドをコピー', 'あとで'], defaultId: 0, cancelId: 1 })
  if (response === 0) clipboard.writeText(UPGRADE_COMMAND)
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (win) {
      if (win.isMinimized()) win.restore()
      win.focus()
    }
  })
  app.on('window-all-closed', () => app.quit())

  // 主モジュールの先頭で await すると、Electron の起動待ちとかち合って止まるため、then で続ける
  app.whenReady().then(async () => {
    Menu.setApplicationMenu(
      Menu.buildFromTemplate([
        { role: 'appMenu' },
        { role: 'editMenu' },
        { label: '表示', submenu: [{ role: 'reload' }, { role: 'forceReload' }, { type: 'separator' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' }] },
        { role: 'windowMenu' },
      ]),
    )
    try {
      createWindow(await startServer())
      notifyUpdate()
    } catch (error) {
      dialog.showErrorBox('Agent Observatory を起動できません', error instanceof Error ? error.message : String(error))
      app.quit()
    }
  })
}
